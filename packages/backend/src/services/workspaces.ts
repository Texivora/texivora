import {
  applicationGrants,
  applications,
  auditEvents,
  invitations,
  siteDomains,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  type CanvasView,
  type LinkTarget,
  workspaceInput,
} from '@texivora/kernel';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';

const makeWorkspaces = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { db } = database;

  const requireWorkspaceOwner = Effect.fnUntraced(function* (
    workspaceId: string,
  ) {
    const { id: actorId } = yield* Actor;
    const [workspace] = yield* database.query(() =>
      db
        .select()
        .from(workspaces)
        .where(
          and(
            eq(workspaces.id, workspaceId),
            eq(workspaces.ownerId, actorId),
            isNull(workspaces.deletedAt),
          ),
        ),
    );

    if (!workspace) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return workspace;
  });

  const listWorkspaces = Effect.fnUntraced(function* (query = '') {
    const { id: actorId } = yield* Actor;
    const records = yield* database.query(() =>
      db
        .select({
          id: workspaces.id,
          name: workspaces.name,
          imageKey: workspaces.imageKey,
          canvasView: workspaces.canvasView,
          linkTarget: workspaces.linkTarget,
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
        .orderBy(asc(workspaces.name), asc(workspaces.id)),
    );

    return records.map(({ id, name, imageKey, canvasView, linkTarget }) => ({
      id,
      name,
      canvasView,
      linkTarget,
      imageUrl: imageKey
        ? `/api/workspaces/${encodeURIComponent(id)}/image?v=${encodeURIComponent(imageKey.split('/').at(-1) ?? '')}`
        : null,
    }));
  });

  const setWorkspaceImage = Effect.fnUntraced(function* (
    workspaceId: string,
    imageKey: string | null,
  ) {
    const { id: actorId } = yield* Actor;
    const previous = yield* requireWorkspaceOwner(workspaceId);
    yield* database.commit(
      sql`${ownsWorkspace(actorId, workspaceId)} AND EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND image_key IS ${previous.imageKey})`,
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
          executionId: execution.id,
        }),
      ],
    );

    return previous.imageKey;
  });

  const setCanvasView = Effect.fnUntraced(function* (
    workspaceId: string,
    canvasView: CanvasView | null,
  ) {
    const { id: actorId } = yield* Actor;
    yield* database.commit(ownsWorkspace(actorId, workspaceId), [
      db
        .update(workspaces)
        .set({ canvasView })
        .where(eq(workspaces.id, workspaceId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: 'workspace.canvas_view_changed',
        executionId: execution.id,
      }),
    ]);

    return { canvasView };
  });

  const setLinkTarget = Effect.fnUntraced(function* (
    workspaceId: string,
    linkTarget: LinkTarget | null,
  ) {
    const { id: actorId } = yield* Actor;
    yield* database.commit(ownsWorkspace(actorId, workspaceId), [
      db
        .update(workspaces)
        .set({ linkTarget })
        .where(eq(workspaces.id, workspaceId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: 'workspace.link_target_changed',
        executionId: execution.id,
      }),
    ]);

    return { linkTarget };
  });

  const saveWorkspace = Effect.fnUntraced(function* (
    input: unknown,
    id?: string,
  ) {
    const { id: actorId } = yield* Actor;
    const value = yield* parseInput(workspaceInput, input);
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
    const [, records] = yield* database.commit(
      id
        ? ownsWorkspace(actorId, id)
        : sql`EXISTS (SELECT 1 FROM users WHERE id = ${actorId})`,
      [
        write,
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          operation: id ? 'workspace.updated' : 'workspace.created',
          executionId: execution.id,
        }),
      ],
    );

    const record = records[0];

    if (!record) {
      return yield* Effect.die(new Error('Mutation returned no resource.'));
    }

    return record;
  });

  const deleteWorkspace = Effect.fnUntraced(function* (workspaceId: string) {
    const { id: actorId } = yield* Actor;
    const applicationIds = db
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.workspaceId, workspaceId));
    yield* database.commit(ownsWorkspace(actorId, workspaceId), [
      db
        .update(invitations)
        .set({ revokedAt: new Date() })
        .where(inArray(invitations.applicationId, applicationIds)),
      db
        .delete(applicationGrants)
        .where(inArray(applicationGrants.applicationId, applicationIds)),
      // Frees the domains, which nobody could remove from here afterwards.
      db
        .update(siteDomains)
        .set({ status: 'unproven' })
        .where(inArray(siteDomains.applicationId, applicationIds)),
      db
        .update(workspaces)
        .set({ deletedAt: new Date() })
        .where(eq(workspaces.id, workspaceId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId,
        workspaceId,
        operation: 'workspace.deleted',
        executionId: execution.id,
      }),
    ]);

    return { deleted: true };
  });

  return {
    requireWorkspaceOwner,
    listWorkspaces,
    setWorkspaceImage,
    setCanvasView,
    setLinkTarget,
    saveWorkspace,
    deleteWorkspace,
  };
});

export class Workspaces extends Context.Service<Workspaces>()(
  '@texivora/backend/Workspaces',
  { make: makeWorkspaces },
) {
  static layer = Layer.effect(Workspaces, Workspaces.make);
}
