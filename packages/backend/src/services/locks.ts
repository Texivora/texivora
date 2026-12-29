import {
  auditEvents,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import {
  brokenCopy,
  brokenDesign,
  brokenLock,
  type Component,
  LockError,
  LockedError,
  type PageDocument,
  type PageNode,
  type PropertyGroup,
  pageDocument,
  propertyGroup,
} from '@texivora/kernel';
import { locks } from '@texivora/permissions-plugin/tables';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';
import { savedComponents } from './saved-components';
import { tenantTable } from './tenant-table';

const maximumLocks = 200;

/** Something about to be saved, by the ID that its locks name. */
type Change = {
  id: string;
  document: PageDocument;
  /** What it was. Something new has no locks to keep. */
  previous?: PageDocument | undefined;
};

function elementName(node: PageNode) {
  return node.name ?? node.type;
}

const makeLocks = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const { db, query } = database;

  const projectComponents = (projectId: string) =>
    savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
      Effect.map(({ components }) => components.components),
    );

  const readLocks = Effect.fnUntraced(function* (projectId: string) {
    const stored = tenantTable(db, locks, { applicationId: projectId });
    const rows = yield* query(() => stored.select());

    return rows.map(({ id, resourceId, elementId, groups }) => ({
      id,
      resourceId,
      elementId,
      groups: groups.filter(
        (group): group is PropertyGroup =>
          propertyGroup.safeParse(group).success,
      ),
    }));
  });

  /** The pages of a project that have locks, as they were last saved. */
  const lockedPages = Effect.fnUntraced(function* (projectId: string) {
    const rows = yield* query(() =>
      db
        .select({ id: projectPages.id, document: pageRevisions.document })
        .from(projectPages)
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
            sql`${projectPages.id} IN (SELECT resource_id FROM locks WHERE application_id = ${projectId})`,
          ),
        ),
    );

    return yield* Effect.forEach(rows, ({ id, document }) =>
      parseInput(pageDocument, JSON.parse(document)).pipe(
        Effect.map((page) => ({ id, document: page })),
      ),
    );
  });

  /** The locks of a project, for everyone who can open it. */
  const listLocks = Effect.fnUntraced(function* (projectId: string) {
    yield* applicationsService.requireApplication(projectId, 'project.view');

    return (yield* readLocks(projectId)).map(({ id: _, ...lock }) => lock);
  });

  /** Locks an element of a page or a component, in place of an older lock. */
  const setLock = Effect.fnUntraced(function* (
    projectId: string,
    {
      resourceId,
      elementId,
      groups,
    }: {
      resourceId: string;
      elementId: string;
      groups: readonly PropertyGroup[];
    },
  ) {
    const { id: actorId } = yield* Actor;
    const { workspaceId } = yield* applicationsService.requireApplication(
      projectId,
      'locks.edit',
    );
    const components = yield* projectComponents(projectId);
    const design = components.find(({ id }) => id === resourceId)?.design;
    const [page] = design
      ? []
      : yield* query(() =>
          db
            .select({ document: pageRevisions.document })
            .from(projectPages)
            .innerJoin(
              pageRevisions,
              and(
                eq(pageRevisions.pageId, projectPages.id),
                eq(pageRevisions.revision, projectPages.revision),
              ),
            )
            .where(
              and(
                eq(projectPages.id, resourceId),
                eq(projectPages.applicationId, projectId),
                isNull(projectPages.deletedAt),
              ),
            ),
        );
    const document =
      design ??
      (page && (yield* parseInput(pageDocument, JSON.parse(page.document))));

    if (!document?.nodes.some(({ id }) => id === elementId)) {
      return yield* Effect.fail(new LockError({ reason: 'missing' }));
    }

    const stored = tenantTable(db, locks, { applicationId: projectId });
    const isOther = sql`NOT (${locks.resourceId} = ${resourceId} AND ${locks.elementId} = ${elementId})`;
    const others = yield* query(() => stored.select(isOther));

    if (others.length >= maximumLocks) {
      return yield* Effect.fail(new LockError({ reason: 'limit' }));
    }

    yield* database.commit(
      hasProjectPermission(actorId, projectId, 'locks.edit'),
      [
        // With those of deleted pages, which count for nothing.
        stored.delete(
          sql`(NOT ${isOther} OR ${locks.resourceId} IN (SELECT id FROM project_pages WHERE application_id = ${projectId} AND deleted_at IS NOT NULL))`,
        ),
        stored.insert({
          id: crypto.randomUUID(),
          resourceId,
          elementId,
          groups: [...groups],
          setBy: actorId,
        }),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          applicationId: projectId,
          operation: 'lock.set',
          executionId: execution.id,
        }),
      ],
    );
  });

  const liftLock = Effect.fnUntraced(function* (
    projectId: string,
    { resourceId, elementId }: { resourceId: string; elementId: string },
  ) {
    const { id: actorId } = yield* Actor;
    const { workspaceId } = yield* applicationsService.requireApplication(
      projectId,
      'locks.edit',
    );
    const stored = tenantTable(db, locks, { applicationId: projectId });

    yield* database.commit(
      hasProjectPermission(actorId, projectId, 'locks.edit'),
      [
        stored.delete(
          sql`${locks.resourceId} = ${resourceId} AND ${locks.elementId} = ${elementId}`,
        ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId,
          workspaceId,
          applicationId: projectId,
          operation: 'lock.lifted',
          executionId: execution.id,
        }),
      ],
    );
  });

  /**
   * Refuses to save or delete something that someone who can't edit locks has
   * to leave as it is. The guard it returns belongs in the same write, and no
   * longer holds once the project gets another lock.
   */
  const requireKept = Effect.fnUntraced(function* (
    projectId: string,
    {
      changes = [],
      removed = [],
      components: changed,
    }: {
      changes?: readonly Change[];
      /** The IDs of what is deleted. */
      removed?: readonly string[];
      /** What the project's components become. */
      components?: (saved: readonly Component[]) => readonly Component[];
    },
  ) {
    const { id: actorId } = yield* Actor;
    const canEdit = hasProjectPermission(actorId, projectId, 'locks.edit');
    const found = yield* readLocks(projectId);
    const guard = sql`(${canEdit} OR NOT EXISTS (SELECT 1 FROM locks WHERE application_id = ${projectId} AND id NOT IN (SELECT value FROM json_each(${JSON.stringify(found.map(({ id }) => id))}))))`;

    if (found.length === 0) {
      return guard;
    }

    const [access] = yield* query(() =>
      db.all<{ allowed: number }>(sql`SELECT ${canEdit} AS allowed`),
    );

    if (access?.allowed) {
      return canEdit;
    }

    function locksOf(id: string) {
      return found.filter(({ resourceId }) => resourceId === id);
    }

    const pages = yield* lockedPages(projectId);
    const before = changed ? yield* projectComponents(projectId) : [];
    const after = changed?.(before) ?? [];
    const broken = [
      ...changes.map(
        ({ id, document, previous }) =>
          previous && brokenLock(previous, document, locksOf(id)),
      ),
      ...pages
        .filter(({ id }) => removed.includes(id))
        .map(({ id, document }) =>
          brokenLock(document, undefined, locksOf(id)),
        ),
      ...before.map((component) =>
        brokenDesign(
          component,
          after.find(({ id }) => id === component.id),
          locksOf(component.id),
        ),
      ),
      ...(changed
        ? [
            ...pages,
            ...before.map(({ id, design }) => ({ id, document: design })),
          ].map(({ id, document }) =>
            brokenCopy(document, locksOf(id), before, after),
          )
        : []),
    ].find((node) => node !== undefined);

    if (broken) {
      return yield* Effect.fail(new LockedError({ name: elementName(broken) }));
    }

    return guard;
  });

  return { listLocks, setLock, liftLock, requireKept };
});

export class Locks extends Context.Service<Locks>()('@texivora/backend/Locks', {
  make: makeLocks,
}) {
  static layer = Layer.effect(Locks, Locks.make);
}
