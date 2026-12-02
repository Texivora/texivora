import '@tanstack/react-start/server-only';
import type { Database } from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  applicationIconSource,
  applicationInput,
  authorizeApplication,
  workspaceInput,
} from '@texivora/kernel';
import { and, asc, eq, exists, inArray, isNull, or, sql } from 'drizzle-orm';
import { applicationIcon } from './application-icon';
import { commitMutation } from './mutation';

type Application = typeof applications.$inferSelect;

function presentApplication(application: Application) {
  return {
    id: application.id,
    workspaceId: application.workspaceId,
    name: application.name,
    description: application.description,
    externalUrl: application.externalUrl,
    icon: applicationIcon(application).present(),
  };
}

export function createManagement(
  db: Database,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  async function requireWorkspaceOwner(
    workspaceId: string,
    executor: Pick<Database, 'select'> = db,
  ) {
    const [workspace] = await executor
      .select()
      .from(workspaces)
      .where(
        and(
          eq(workspaces.id, workspaceId),
          eq(workspaces.ownerId, actorId),
          isNull(workspaces.deletedAt),
        ),
      );

    if (!workspace) {
      throw new AccessDeniedError(undefined);
    }

    return workspace;
  }

  async function requireApplication(
    applicationId: string,
    permission: 'read' | 'manage' | 'share',
  ) {
    const [record] = await db
      .select({ application: applications, ownerId: workspaces.ownerId })
      .from(applications)
      .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
      .where(
        and(eq(applications.id, applicationId), isNull(workspaces.deletedAt)),
      );

    if (!record) {
      throw new AccessDeniedError(undefined);
    }

    const [grant] = await db
      .select()
      .from(applicationGrants)
      .where(
        and(
          eq(applicationGrants.applicationId, applicationId),
          eq(applicationGrants.userId, actorId),
        ),
      );
    authorizeApplication(
      {
        isWorkspaceOwner: record.ownerId === actorId,
        applicationRole: grant?.role ?? null,
      },
      permission,
    );

    return record.application;
  }

  async function listWorkspaces(query = '') {
    const records = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        imageKey: workspaces.imageKey,
      })
      .from(workspaces)
      .where(
        and(
          eq(workspaces.ownerId, actorId),
          isNull(workspaces.deletedAt),
          query
            ? sql`instr(lower(${workspaces.name}), lower(${query})) > 0`
            : undefined,
        ),
      )
      .orderBy(asc(workspaces.name), asc(workspaces.id));

    return records.map(({ id, name, imageKey }) => ({
      id,
      name,
      imageUrl: imageKey
        ? `/api/workspaces/${encodeURIComponent(id)}/image?v=${encodeURIComponent(imageKey.split('/').at(-1) ?? '')}`
        : null,
    }));
  }

  function ownsWorkspace(workspaceId: string) {
    return sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND owner_id = ${actorId} AND deleted_at IS NULL)`;
  }

  async function setWorkspaceImage(
    workspaceId: string,
    imageKey: string | null,
  ) {
    const previous = await requireWorkspaceOwner(workspaceId);
    await commitMutation(
      db,
      sql`${ownsWorkspace(workspaceId)} AND EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND image_key IS ${previous.imageKey})`,
      [
        db
          .update(workspaces)
          .set({ imageKey })
          .where(eq(workspaces.id, workspaceId)),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          operation: imageKey
            ? 'workspace.image_updated'
            : 'workspace.image_removed',
          executionId,
        }),
      ],
    );

    return previous.imageKey;
  }

  async function listApplications() {
    const records = await db
      .select({ application: applications })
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
      );

    return records.map(({ application }) => presentApplication(application));
  }

  async function searchManagedApplications(query = '', workspaceId?: string) {
    const records = await db
      .select({ application: applications })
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
      .orderBy(asc(applications.name), asc(applications.id));

    return records.map(({ application }) => presentApplication(application));
  }

  async function saveWorkspace(input: unknown, id?: string) {
    const value = workspaceInput.parse(input);
    const workspaceId = id ?? crypto.randomUUID();
    const write = id
      ? db
          .update(workspaces)
          .set(value)
          .where(eq(workspaces.id, workspaceId))
          .returning()
      : db
          .insert(workspaces)
          .values({ ...value, id: workspaceId, ownerId: actorId })
          .returning();
    const [, records] = await commitMutation(
      db,
      id
        ? ownsWorkspace(id)
        : sql`EXISTS (SELECT 1 FROM users WHERE id = ${actorId})`,
      [
        write,
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          operation: id ? 'workspace.updated' : 'workspace.created',
          executionId,
        }),
      ],
    );

    const record = records[0];

    if (!record) {
      throw new Error('Mutation returned no resource.');
    }

    return record;
  }

  async function saveApplication(
    workspaceId: string,
    input: unknown,
    id?: string,
  ) {
    const value = applicationInput.parse(input);
    const applicationId = id ?? crypto.randomUUID();
    const authorized = id
      ? sql`${ownsWorkspace(workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${id} AND workspace_id = ${workspaceId})`
      : ownsWorkspace(workspaceId);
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
    const [, records] = await commitMutation(db, authorized, [
      write,
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        applicationId,
        operation: id ? 'application.updated' : 'application.created',
        executionId,
      }),
    ]);

    const record = records[0];

    if (!record) {
      throw new Error('Mutation returned no resource.');
    }

    return record;
  }

  // Every icon change requires that the application is unchanged since it was read.
  async function changeIcon(
    application: Application,
    values: Partial<
      Pick<Application, 'iconSource' | 'iconKey' | 'faviconKey' | 'faviconUrl'>
    >,
    operation: string,
  ) {
    await commitMutation(
      db,
      sql`${ownsWorkspace(application.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${application.id} AND workspace_id = ${application.workspaceId} AND external_url = ${application.externalUrl} AND icon_source = ${application.iconSource} AND icon_key IS ${application.iconKey} AND favicon_key IS ${application.faviconKey})`,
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
          executionId,
        }),
      ],
    );
  }

  async function setApplicationIconSource(
    applicationId: string,
    input: unknown,
  ) {
    const iconSource = applicationIconSource.parse(input);
    const application = await requireApplication(applicationId, 'manage');

    if (iconSource === 'upload' && !application.iconKey) {
      throw new AccessDeniedError(undefined);
    }

    await changeIcon(
      application,
      { iconSource },
      'application.icon_source_updated',
    );

    return { saved: true };
  }

  async function setApplicationUpload(
    application: Application,
    iconKey: string | null,
  ) {
    const remaining =
      application.iconSource === 'upload' ? 'favicon' : application.iconSource;
    await changeIcon(
      application,
      { iconKey, iconSource: iconKey ? 'upload' : remaining },
      iconKey ? 'application.icon_uploaded' : 'application.icon_removed',
    );

    return application.iconKey;
  }

  async function setApplicationFavicon(
    application: Application,
    faviconKey: string | null,
  ) {
    await changeIcon(
      application,
      { faviconKey, faviconUrl: faviconKey ? application.externalUrl : null },
      'application.favicon_updated',
    );

    return application.faviconKey;
  }

  async function deleteWorkspace(workspaceId: string) {
    const applicationIds = db
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId));
    await commitMutation(db, ownsWorkspace(workspaceId), [
      db
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(inArray(invitations.applicationId, applicationIds)),
      db
        .delete(applicationGrants)
        .where(inArray(applicationGrants.applicationId, applicationIds)),
      db
        .update(workspaces)
        .set({ deletedAt: new Date() })
        .where(eq(workspaces.id, workspaceId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: 'workspace.deleted',
        executionId,
      }),
    ]);

    return { deleted: true };
  }

  return {
    searchManagedApplications,
    listWorkspaces,
    listApplications,
    saveWorkspace,
    saveApplication,
    deleteWorkspace,
    requireApplication,
    requireWorkspaceOwner,
    setWorkspaceImage,
    setApplicationIconSource,
    setApplicationUpload,
    setApplicationFavicon,
  };
}
