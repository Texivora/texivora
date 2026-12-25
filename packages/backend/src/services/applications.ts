import {
  applicationGrants,
  applications,
  auditEvents,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  type ApplicationPermission,
  applicationIconSource,
  applicationInput,
  authorizeApplication,
  monogramColor,
  type PartKind,
  type ProjectAccessRole,
  roleAllows,
} from '@texivora/kernel';
import { and, asc, eq, exists, isNull, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { applicationIcon } from '../media/application-icon';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { grantRole, ownsWorkspace } from './ownership';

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

// The page an app opens at, in the order that Pages lists them, so opening a
// project needs no list of its pages first.
const firstPageId = sql.raw(
  `(SELECT id FROM project_pages WHERE application_id = parts.application_id AND part_id = parts.id AND deleted_at IS NULL ORDER BY coalesce(substr(slug, 1, 1) = '_', 0), created_at, id LIMIT 1)`,
);

// A project's parts as JSON, oldest first, read alongside the project.
const projectParts = sql<string>`(SELECT json_group_array(json_object('id', id, 'kind', kind, 'name', name, 'revision', revision, 'archived', json(CASE WHEN archived_at IS NULL THEN 'false' ELSE 'true' END), 'firstPageId', ${firstPageId})) FROM (SELECT * FROM project_parts WHERE application_id = ${applications.id} ORDER BY created_at, id) AS parts)`;

// The actor's role in each listed project: its workspace owner, else their
// grant's role.
function actorRole(actorId: string) {
  return sql<ProjectAccessRole>`CASE WHEN ${workspaces.ownerId} = ${actorId} THEN 'owner' ELSE (SELECT CASE WHEN role = 'client' THEN 'viewer' ELSE role END FROM application_grants WHERE application_id = ${applications.id} AND user_id = ${actorId}) END`;
}

function presentApplication(
  application: Application,
  parts: string,
  workspaceLinkTarget: Application['linkTarget'],
  role: ProjectAccessRole,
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
    // Its workspace's choice, which people the project is shared with can
    // inherit without seeing the workspace itself.
    workspaceLinkTarget,
    icon: applicationIcon(application).present(),
    parts: (JSON.parse(parts) as PresentedPart[]).map((part) => ({
      ...part,
      firstPageId: roleAllows(role, 'design') ? part.firstPageId : null,
    })),
    // What the viewer may do in the project. The server checks every
    // operation again; this only decides what Studio offers.
    role,
  };
}

const makeApplications = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { db } = database;

  const requireApplication = Effect.fnUntraced(function* (
    applicationId: string,
    permission: ApplicationPermission,
  ) {
    const { id: actorId } = yield* Actor;
    const [record] = yield* database.query(() =>
      db
        .select({ application: applications, ownerId: workspaces.ownerId })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .where(
          and(eq(applications.id, applicationId), isNull(workspaces.deletedAt)),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [grant] = yield* database.query(() =>
      db
        .select()
        .from(applicationGrants)
        .where(
          and(
            eq(applicationGrants.applicationId, applicationId),
            eq(applicationGrants.userId, actorId),
          ),
        ),
    );
    yield* Effect.try({
      try: () =>
        authorizeApplication(
          {
            isWorkspaceOwner: record.ownerId === actorId,
            applicationRole: grant ? grantRole(grant.role) : null,
          },
          permission,
        ),
      catch: () => new AccessDeniedError(undefined),
    });

    return record.application;
  });

  const listApplications = Effect.fnUntraced(function* () {
    const { id: actorId } = yield* Actor;
    const records = yield* database.query(() =>
      db
        .select({
          application: applications,
          parts: projectParts,
          workspaceLinkTarget: workspaces.linkTarget,
          role: actorRole(actorId),
        })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .where(
          and(
            isNull(workspaces.deletedAt),
            or(
              eq(workspaces.ownerId, actorId),
              exists(
                db
                  .select()
                  .from(applicationGrants)
                  .where(
                    and(
                      eq(applicationGrants.applicationId, applications.id),
                      eq(applicationGrants.userId, actorId),
                    ),
                  ),
              ),
            ),
          ),
        ),
    );

    return records.map(({ application, parts, workspaceLinkTarget, role }) =>
      presentApplication(application, parts, workspaceLinkTarget, role),
    );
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
          parts: projectParts,
          workspaceLinkTarget: workspaces.linkTarget,
          role: actorRole(actorId),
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

    return records.map(({ application, parts, workspaceLinkTarget, role }) =>
      presentApplication(application, parts, workspaceLinkTarget, role),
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
    const application = yield* requireApplication(applicationId, 'manage');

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
    const application = yield* requireApplication(applicationId, 'manage');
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
