import '@tanstack/react-start/server-only';
import {
  type Database,
  type DatabaseExecutor,
  withActorTransaction,
} from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  applicationInput,
  authorizeApplication,
  workspaceInput,
} from '@texivora/kernel';
import { and, asc, eq, exists, ilike, inArray, isNull, or } from 'drizzle-orm';

function createScopedManagement(
  db: DatabaseExecutor,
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
      )
      .for('update');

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
      .leftJoin(workspaces, eq(applications.workspaceId, workspaces.id))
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
            ? ilike(workspaces.name, `%${query.replace(/[\\%_]/g, '\\$&')}%`)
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

  async function setWorkspaceImage(
    workspaceId: string,
    imageKey: string | null,
  ) {
    return db.transaction(async (tx) => {
      const [workspace] = await tx
        .select()
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, workspaceId),
            eq(workspaces.ownerId, actorId),
            isNull(workspaces.deletedAt),
          ),
        )
        .for('update');

      if (!workspace) {
        throw new AccessDeniedError(undefined);
      }

      await tx
        .update(workspaces)
        .set({ imageKey })
        .where(
          and(eq(workspaces.id, workspaceId), eq(workspaces.ownerId, actorId)),
        );
      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: imageKey
          ? 'workspace.image_updated'
          : 'workspace.image_removed',
        executionId,
      });

      return workspace.imageKey;
    });
  }

  async function listApplications() {
    return db
      .select({
        id: applications.id,
        workspaceId: applications.workspaceId,
        name: applications.name,
        description: applications.description,
        externalUrl: applications.externalUrl,
      })
      .from(applications)
      .leftJoin(workspaces, eq(applications.workspaceId, workspaces.id))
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
  }

  async function searchManagedApplications(query = '', workspaceId?: string) {
    return db
      .select({
        id: applications.id,
        workspaceId: applications.workspaceId,
        name: applications.name,
        description: applications.description,
        externalUrl: applications.externalUrl,
      })
      .from(applications)
      .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
      .where(
        and(
          eq(workspaces.ownerId, actorId),
          isNull(workspaces.deletedAt),
          workspaceId ? eq(applications.workspaceId, workspaceId) : undefined,
          query
            ? ilike(applications.name, `%${query.replace(/[\\%_]/g, '\\$&')}%`)
            : undefined,
        ),
      )
      .orderBy(asc(applications.name), asc(applications.id));
  }

  async function saveWorkspace(input: unknown, id?: string) {
    const value = workspaceInput.parse(input);
    const workspaceId = id ?? crypto.randomUUID();

    if (id) {
      await requireWorkspaceOwner(id);
    }

    return db.transaction(async (tx) => {
      const [workspace] = id
        ? await tx
            .update(workspaces)
            .set(value)
            .where(
              and(
                eq(workspaces.id, id),
                eq(workspaces.ownerId, actorId),
                isNull(workspaces.deletedAt),
              ),
            )
            .returning()
        : await tx
            .insert(workspaces)
            .values({ ...value, id: workspaceId, ownerId: actorId })
            .returning();

      if (!workspace) {
        throw new AccessDeniedError(undefined);
      }

      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: id ? 'workspace.updated' : 'workspace.created',
        executionId,
      });

      return workspace;
    });
  }

  async function saveApplication(
    workspaceId: string,
    input: unknown,
    id?: string,
  ) {
    const value = applicationInput.parse(input);
    await requireWorkspaceOwner(workspaceId);

    if (id) {
      const application = await requireApplication(id, 'manage');

      if (application.workspaceId !== workspaceId) {
        throw new AccessDeniedError(undefined);
      }
    }

    return db.transaction(async (tx) => {
      await requireWorkspaceOwner(workspaceId, tx);
      const applicationId = id ?? crypto.randomUUID();
      const [application] = id
        ? await tx
            .update(applications)
            .set(value)
            .where(
              and(
                eq(applications.id, id),
                eq(applications.workspaceId, workspaceId),
              ),
            )
            .returning()
        : await tx
            .insert(applications)
            .values({ ...value, id: applicationId, workspaceId })
            .returning();
      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        applicationId,
        operation: id ? 'application.updated' : 'application.created',
        executionId,
      });

      return application;
    });
  }

  async function deleteWorkspace(workspaceId: string) {
    return db.transaction(async (tx) => {
      await requireWorkspaceOwner(workspaceId, tx);
      const applicationIds = tx
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.workspaceId, workspaceId));
      await tx
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(inArray(invitations.applicationId, applicationIds));
      await tx
        .delete(applicationGrants)
        .where(inArray(applicationGrants.applicationId, applicationIds));
      await tx
        .update(workspaces)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(workspaces.id, workspaceId),
            eq(workspaces.ownerId, actorId),
            isNull(workspaces.deletedAt),
          ),
        );
      await tx.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: 'workspace.deleted',
        executionId,
      });

      return { deleted: true };
    });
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
  };
}

export function createManagement(
  db: DatabaseExecutor,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  return {
    searchManagedApplications: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['searchManagedApplications']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(
          tx,
          actorId,
          executionId,
        ).searchManagedApplications(...args),
      ),
    listWorkspaces: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['listWorkspaces']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).listWorkspaces(
          ...args,
        ),
      ),
    listApplications: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['listApplications']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).listApplications(
          ...args,
        ),
      ),
    saveWorkspace: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['saveWorkspace']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).saveWorkspace(...args),
      ),
    saveApplication: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['saveApplication']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).saveApplication(
          ...args,
        ),
      ),
    deleteWorkspace: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['deleteWorkspace']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).deleteWorkspace(
          ...args,
        ),
      ),
    requireApplication: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['requireApplication']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).requireApplication(
          ...args,
        ),
      ),
    requireWorkspaceOwner: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['requireWorkspaceOwner']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).requireWorkspaceOwner(
          ...args,
        ),
      ),
    setWorkspaceImage: (
      ...args: Parameters<
        ReturnType<typeof createScopedManagement>['setWorkspaceImage']
      >
    ) =>
      withActorTransaction(db, actorId, (tx) =>
        createScopedManagement(tx, actorId, executionId).setWorkspaceImage(
          ...args,
        ),
      ),
  };
}
