import {
  applicationGrants,
  applications,
  auditEvents,
  projectPages,
  projectParts,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  actionsOf,
  allowsActions,
  applicationIconSource,
  applicationInput,
  grantableAction,
  monogramColor,
  type PartKind,
  type ProjectAccessRole,
  type ProjectAction,
  type ProjectRole,
  projectAction,
  type RequiredActions,
} from '@texivora/kernel';
import { allowedActions, type RoleStart } from '@texivora/permissions-plugin';
import { roles } from '@texivora/permissions-plugin/tables';
import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { QueryBuilder } from 'drizzle-orm/sqlite-core';
import { Context, Effect, Layer } from 'effect';
import { applicationIcon } from '../media/application-icon';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { grantRole, ownsWorkspace, seesPage } from './ownership';
import { listedPageOrder } from './page-order';

type Application = typeof applications.$inferSelect;
/** A part as project lists show it. */
type PresentedPart = {
  id: string;
  kind: PartKind;
  name: string;
  revision: number;
  archived: boolean;
  /** The page the app opens at; null without one, or for who cannot design. */
  firstPageId: string | null;
};

const builder = new QueryBuilder();

/**
 * A project's parts as JSON, oldest first, read alongside the project. Each app
 * has the first page that Pages lists for the actor, so opening a project needs
 * no list of its pages first.
 */
function partsJson(actorId: string) {
  const firstPage = builder
    .select({ id: projectPages.id })
    .from(projectPages)
    .where(
      and(
        eq(projectPages.applicationId, projectParts.applicationId),
        eq(projectPages.partId, projectParts.id),
        isNull(projectPages.deletedAt),
        seesPage(actorId, sql`${projectPages.id}`),
      ),
    )
    .orderBy(...listedPageOrder)
    .limit(1);
  const listedParts = builder
    .select({
      id: projectParts.id,
      kind: projectParts.kind,
      name: projectParts.name,
      revision: projectParts.revision,
      archivedAt: projectParts.archivedAt,
      firstPageId: sql<string | null>`(${firstPage})`.as('first_page_id'),
    })
    .from(projectParts)
    .where(eq(projectParts.applicationId, applications.id))
    .orderBy(asc(projectParts.createdAt), asc(projectParts.id))
    .as('parts');

  // Drizzle has no helpers for SQLite's JSON functions.
  return sql<string>`(${builder
    .select({
      parts: sql`json_group_array(json_object('id', ${listedParts.id}, 'kind', ${listedParts.kind}, 'name', ${listedParts.name}, 'revision', ${listedParts.revision}, 'archived', json(iif(${isNull(listedParts.archivedAt)}, 'false', 'true')), 'firstPageId', ${listedParts.firstPageId}))`,
    })
    .from(listedParts)})`;
}

/** The columns that say what a grant lets someone do. */
const grantFields = {
  role: applicationGrants.role,
  roleId: applicationGrants.roleId,
  startsWith: roles.startsWith,
  rules: sql<string>`(SELECT json_group_array(json_object('action', q.action, 'allows', q.allows)) FROM role_rules q WHERE q.role_id = ${roles.id})`,
};

type Grant = {
  role: ProjectRole | 'client' | null;
  roleId: string | null;
  startsWith: RoleStart | null;
  rules: string;
};

const ownRole = and(
  eq(roles.id, applicationGrants.roleId),
  eq(roles.workspaceId, applications.workspaceId),
);

/** The actions of a role that the workspace made, or null without one. */
function ownRoleActions({ roleId, startsWith, rules }: Grant) {
  if (!roleId) {
    return null;
  }

  if (!startsWith) {
    return [];
  }

  const decided = JSON.parse(rules) as { action: string; allows: number }[];
  const granted = allowedActions(
    {
      startsWith,
      rules: decided.map(({ action, allows }) => ({
        action,
        allows: allows === 1,
      })),
    },
    grantableAction.options,
  );

  return projectAction.options.filter(
    (action) =>
      action === 'project.view' ||
      granted.some((allowed) => allowed === action),
  );
}

type Access = {
  role: ProjectAccessRole;
  actions: readonly ProjectAction[];
};

/** What someone may do in a project, or null if it is not shared with them. */
function accessOf(
  { ownerId, ...grant }: Grant & { ownerId: string },
  actorId: string,
): Access | null {
  if (ownerId === actorId) {
    return { role: 'owner', actions: actionsOf('owner') };
  }

  if (!grant.role) {
    return null;
  }

  const role = grantRole(grant.role);

  return { role, actions: ownRoleActions(grant) ?? actionsOf(role) };
}

function presentApplication(
  application: Application,
  parts: string,
  workspaceLinkTarget: Application['linkTarget'],
  { role, actions }: Access,
) {
  return {
    id: application.id,
    workspaceId: application.workspaceId,
    name: application.name,
    description: application.description,
    type: application.projectType,
    configurationRevision: application.configurationRevision,
    externalUrl: application.externalUrl,
    canvasView: application.canvasView,
    linkTarget: application.linkTarget,
    agentAccess: application.agentAccess,
    // Its workspace's choice, which people the project is shared with can
    // inherit without seeing the workspace itself.
    workspaceLinkTarget,
    icon: applicationIcon(application).present(),
    parts: (JSON.parse(parts) as PresentedPart[]).map((part) => ({
      ...part,
      firstPageId: allowsActions(actions, 'pages.edit')
        ? part.firstPageId
        : null,
    })),
    // What the viewer may do in the project. The server checks every
    // operation again; this only decides what Studio offers. With a role that
    // the workspace made, `role` is `viewer` and only `actions` says what it is.
    role,
    actions,
  };
}

const makeApplications = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { db } = database;

  const requireApplication = Effect.fnUntraced(function* (
    applicationId: string,
    actions: RequiredActions,
  ) {
    const { id: actorId } = yield* Actor;
    const [record] = yield* database.query(() =>
      db
        .select({
          application: applications,
          ownerId: workspaces.ownerId,
          ...grantFields,
        })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .leftJoin(
          applicationGrants,
          and(
            eq(applicationGrants.applicationId, applications.id),
            eq(applicationGrants.userId, actorId),
          ),
        )
        .leftJoin(roles, ownRole)
        .where(
          and(eq(applications.id, applicationId), isNull(workspaces.deletedAt)),
        ),
    );

    const access = record ? accessOf(record, actorId) : null;

    if (!record || !access || !allowsActions(access.actions, actions)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return record.application;
  });

  const listApplications = Effect.fnUntraced(function* () {
    const { id: actorId } = yield* Actor;
    const records = yield* database.query(() =>
      db
        .select({
          application: applications,
          parts: partsJson(actorId),
          workspaceLinkTarget: workspaces.linkTarget,
          ownerId: workspaces.ownerId,
          ...grantFields,
        })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .leftJoin(
          applicationGrants,
          and(
            eq(applicationGrants.applicationId, applications.id),
            eq(applicationGrants.userId, actorId),
          ),
        )
        .leftJoin(roles, ownRole)
        .where(
          and(
            isNull(workspaces.deletedAt),
            or(
              eq(workspaces.ownerId, actorId),
              isNotNull(applicationGrants.userId),
            ),
          ),
        ),
    );

    return records.flatMap((record) => {
      const access = accessOf(record, actorId);

      return access
        ? presentApplication(
            record.application,
            record.parts,
            record.workspaceLinkTarget,
            access,
          )
        : [];
    });
  });

  const searchManagedApplications = Effect.fnUntraced(function* (
    query = '',
    workspaceId?: string,
  ) {
    const { id: actorId } = yield* Actor;
    const records = yield* database.query(() =>
      db
        .select({
          application: applications,
          parts: partsJson(actorId),
          workspaceLinkTarget: workspaces.linkTarget,
        })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .where(
          and(
            eq(workspaces.ownerId, actorId),
            isNull(workspaces.deletedAt),
            workspaceId ? eq(applications.workspaceId, workspaceId) : undefined,
            query
              ? sql`instr(lower(${applications.name}), lower(${query})) > 0`
              : undefined,
          ),
        )
        .orderBy(asc(applications.name), asc(applications.id)),
    );

    return records.map(({ application, parts, workspaceLinkTarget }) =>
      presentApplication(application, parts, workspaceLinkTarget, {
        role: 'owner',
        actions: actionsOf('owner'),
      }),
    );
  });

  const saveApplication = Effect.fnUntraced(function* (
    workspaceId: string,
    input: unknown,
    id?: string,
  ) {
    const { id: actorId } = yield* Actor;
    const value = yield* parseInput(applicationInput, input);
    const applicationId = id ?? crypto.randomUUID();
    const authorized = id
      ? sql`${ownsWorkspace(actorId, workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${id} AND workspace_id = ${workspaceId})`
      : ownsWorkspace(actorId, workspaceId);
    const write = id
      ? db
          .update(applications)
          .set(value)
          .where(eq(applications.id, applicationId))
          .returning()
      : db
          .insert(applications)
          .values({ ...value, id: applicationId, workspaceId })
          .returning();
    const [, records] = yield* database.commit(authorized, [
      write,
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        applicationId,
        operation: id ? 'application.updated' : 'application.created',
        executionId: execution.id,
      }),
    ]);

    const record = records[0];

    if (!record) {
      return yield* Effect.die(new Error('Mutation returned no resource.'));
    }

    return record;
  });

  // Every icon change requires that the application is unchanged since it was read.
  const changeIcon = Effect.fnUntraced(function* (
    application: Application,
    values: Partial<
      Pick<
        Application,
        'iconSource' | 'iconKey' | 'faviconKey' | 'faviconUrl' | 'monogramColor'
      >
    >,
    operation: string,
  ) {
    const { id: actorId } = yield* Actor;
    yield* database.commit(
      sql`${ownsWorkspace(actorId, application.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${application.id} AND workspace_id = ${application.workspaceId} AND external_url = ${application.externalUrl} AND icon_source = ${application.iconSource} AND icon_key IS ${application.iconKey} AND favicon_key IS ${application.faviconKey} AND monogram_color IS ${application.monogramColor})`,
      [
        db
          .update(applications)
          .set(values)
          .where(eq(applications.id, application.id)),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId: application.workspaceId,
          applicationId: application.id,
          operation,
          executionId: execution.id,
        }),
      ],
    );
  });

  const setApplicationIconSource = Effect.fnUntraced(function* (
    applicationId: string,
    input: unknown,
  ) {
    const iconSource = yield* parseInput(applicationIconSource, input);
    const application = yield* requireApplication(
      applicationId,
      'project.manage',
    );

    if (iconSource === 'upload' && !application.iconKey) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    yield* changeIcon(
      application,
      { iconSource },
      'application.icon_source_updated',
    );

    return { saved: true };
  });

  const setApplicationMonogram = Effect.fnUntraced(function* (
    applicationId: string,
    input: unknown,
  ) {
    const color = yield* parseInput(monogramColor, input);
    const application = yield* requireApplication(
      applicationId,
      'project.manage',
    );
    yield* changeIcon(
      application,
      { iconSource: 'monogram', monogramColor: color },
      'application.monogram_updated',
    );

    return { saved: true };
  });

  const setApplicationUpload = Effect.fnUntraced(function* (
    application: Application,
    iconKey: string | null,
  ) {
    const remaining =
      application.iconSource === 'upload' ? 'favicon' : application.iconSource;
    yield* changeIcon(
      application,
      { iconKey, iconSource: iconKey ? 'upload' : remaining },
      iconKey ? 'application.icon_uploaded' : 'application.icon_removed',
    );

    return application.iconKey;
  });

  const setApplicationFavicon = Effect.fnUntraced(function* (
    application: Application,
    faviconKey: string | null,
  ) {
    yield* changeIcon(
      application,
      { faviconKey, faviconUrl: faviconKey ? application.externalUrl : null },
      'application.favicon_updated',
    );

    return application.faviconKey;
  });

  return {
    requireApplication,
    listApplications,
    searchManagedApplications,
    saveApplication,
    setApplicationIconSource,
    setApplicationMonogram,
    setApplicationUpload,
    setApplicationFavicon,
  };
});

export class Applications extends Context.Service<Applications>()(
  '@texivora/backend/Applications',
  { make: makeApplications },
) {
  static layer = Layer.effect(Applications, Applications.make);
}
