import {
  pageRevisions,
  projectPages,
  projectParts,
} from '@texivora/database/schema';
import { pageDocument } from '@texivora/kernel';
import { and, asc, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Actor } from './actor';
import { Database } from './database';
import { parseInput } from './input';
import { seesPage } from './ownership';

/** Stands for the name of a page that someone can't see. */
export const hiddenPageName = 'A page you can’t see';

/** What someone may know a page as. */
export function shownPageName({
  name,
  hidden,
}: {
  name: string;
  hidden?: boolean | undefined;
}) {
  return hidden ? hiddenPageName : name;
}

/** Whether the actor can't see a page that is read. */
export function isHidden(actorId: string) {
  return sql<boolean>`NOT ${seesPage(actorId, sql`${projectPages.id}`)}`.mapWith(
    Boolean,
  );
}

/** Matches pages whose saved document has this text anywhere in it. */
export function mentions(text: string) {
  return sql`instr(${pageRevisions.document}, ${text}) > 0`;
}

/**
 * The saved pages of a project, in any of its apps, that match `filter`,
 * without checking who asks. Deleting something that pages use reads it to
 * find them. Those that the actor can't see are `hidden`, and have no name.
 */
export const savedPages = Effect.fnUntraced(function* (
  projectId: string,
  filter: SQL,
) {
  const { db, query } = yield* Database;
  const { id: actorId } = yield* Actor;
  const rows = yield* query(() =>
    db
      .select({
        pageId: projectPages.id,
        page: projectPages.name,
        app: projectParts.name,
        partId: projectPages.partId,
        // An archived app's pages still count, but their editor is closed.
        archived: sql<boolean>`${projectParts.archivedAt} IS NOT NULL`.mapWith(
          Boolean,
        ),
        hidden: isHidden(actorId),
        document: pageRevisions.document,
      })
      .from(projectPages)
      .leftJoin(projectParts, eq(projectParts.id, projectPages.partId))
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
          filter,
        ),
      )
      .orderBy(projectParts.name, projectPages.name),
  );

  return yield* Effect.forEach(rows, ({ document, partId, ...row }) =>
    parseInput(pageDocument, JSON.parse(document)).pipe(
      Effect.map((parsed) => ({
        ...row,
        page: shownPageName({ name: row.page, hidden: row.hidden }),
        // Pages from before projects had apps belong to its first Web app,
        // which shares the project's ID.
        partId: partId ?? projectId,
        document: parsed,
      })),
    ),
  );
});

/**
 * An app's saved pages in the order they were made, without checking who asks.
 * Edits that were not saved yet are not in them. Those that the actor can't see
 * are `hidden`, for whoever shows them.
 */
export const appPages = Effect.fnUntraced(function* (
  projectId: string,
  partId: string,
) {
  const { db, query } = yield* Database;
  const { id: actorId } = yield* Actor;
  const rows = yield* query(() =>
    db
      .select({
        id: projectPages.id,
        name: pageRevisions.name,
        slug: projectPages.slug,
        revision: projectPages.revision,
        document: pageRevisions.document,
        title: pageRevisions.title,
        description: pageRevisions.description,
        hidden: isHidden(actorId),
      })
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
          eq(projectPages.partId, partId),
          isNull(projectPages.deletedAt),
        ),
      )
      .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
  );

  return yield* Effect.forEach(rows, (row) =>
    parseInput(pageDocument, JSON.parse(row.document)).pipe(
      Effect.map((document) => ({ ...row, document })),
    ),
  );
});

/**
 * What pages are called in a message. Pages of different apps can share a
 * name, so each names its app when there is more than one. A page of an
 * archived app says so, since nobody can open it until the app is restored.
 */
export function pageNames(
  pages: readonly {
    page: string;
    app: string | null;
    partId: string;
    archived: boolean;
  }[],
) {
  const apps = new Set(pages.map(({ partId }) => partId));

  return pages.map(({ page, app, archived }) => {
    if (app && archived) {
      return `${app} / ${page} (archived app)`;
    }

    return app && apps.size > 1 ? `${app} / ${page}` : page;
  });
}
