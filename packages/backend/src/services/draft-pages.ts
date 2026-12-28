import type { Database } from '@texivora/database';
import {
  draftChanges,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import { pageRoleOf } from '@texivora/kernel';
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import type { Effect } from 'effect';
import { withoutRemoved } from './draft-overlay';
import type { DraftPage } from './draft-store';
import type { UndrawnPage } from './drawn-sites';
import type { appPages } from './saved-pages';

type SavedPage = Effect.Success<ReturnType<typeof appPages>>[number];

type AcceptedPages = {
  draftId: string;
  projectId: string;
  partId: string;
  pageIds: readonly string[];
  actorId: string;
  now: Date;
};

function field(name: string) {
  return sql<string>`json_extract(${draftChanges.document}, ${`$.${name}`})`;
}

function accepted({ draftId, pageIds }: AcceptedPages) {
  return and(
    eq(draftChanges.draftId, draftId),
    eq(draftChanges.kind, 'page'),
    sql`${draftChanges.resourceId} IN (SELECT value FROM json_each(${JSON.stringify(pageIds)}))`,
  );
}

/** The app's pages as a draft adds, changes and deletes them. */
export function withChanges(
  saved: readonly SavedPage[],
  changes: readonly DraftPage[],
  removed: readonly { id: string }[],
): UndrawnPage[] {
  return [
    ...withoutRemoved(saved, removed).map((page) => {
      const change = changes.find(({ id }) => id === page.id);

      return change
        ? {
            ...change,
            // A page for errors keeps the slug that says what it is for.
            slug: pageRoleOf(page.slug) ? page.slug : change.slug,
          }
        : page;
    }),
    ...changes.filter(({ base }) => base === undefined),
  ];
}

/*
 * Pages are copied inside the database, however many there are.
 */

/** Adds new pages of a draft to their app. */
export function addPages(db: Database, pages: AcceptedPages) {
  const { projectId, partId, now } = pages;

  return db.insert(projectPages).select(
    db
      .select({
        id: draftChanges.resourceId,
        applicationId: sql<string>`${projectId}`.as('application_id'),
        partId: sql<string>`${partId}`.as('part_id'),
        name: field('name').as('name'),
        revision: sql<number>`1`.as('page_revision'),
        slug: field('slug').as('slug'),
        deletedAt: sql<null>`NULL`.as('deleted_at'),
        // Pages keep their order, which follows when they were made.
        createdAt:
          sql<Date>`${now.getTime()} + row_number() OVER (ORDER BY rowid)`.as(
            'created_at',
          ),
      })
      .from(draftChanges)
      .where(accepted(pages)),
  );
}

/**
 * Changes pages that their app has already as a draft has them. Those in
 * `addressed` keep their address.
 */
export function changePages(
  db: Database,
  pages: AcceptedPages,
  addressed: readonly string[],
) {
  const { draftId, pageIds } = pages;
  const changed = inArray(projectPages.id, [...pageIds]);
  const change = (name: string) =>
    sql`(SELECT json_extract(document, ${`$.${name}`}) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page' AND resource_id = ${projectPages}.id)`;

  return [
    // First, so that pages can take each other's addresses. The slug of a page
    // for errors says what it is for, and stays.
    db
      .update(projectPages)
      .set({ slug: null })
      .where(
        and(
          changed,
          notInArray(projectPages.id, [...addressed]),
          sql`substr(${projectPages.slug}, 1, 1) <> '_'`,
        ),
      ),
    db
      .update(projectPages)
      .set({
        name: sql`${change('name')}`,
        slug: sql`coalesce(${projectPages.slug}, ${change('slug')})`,
        revision: sql`${projectPages.revision} + 1`,
      })
      .where(changed),
  ] as const;
}

/** Keeps what the pages are now as their newest revision. */
export function addRevisions(db: Database, pages: AcceptedPages) {
  const { projectId, actorId, now } = pages;

  return db.insert(pageRevisions).select(
    db
      .select({
        pageId: projectPages.id,
        applicationId: sql<string>`${projectId}`.as('application_id'),
        revision: sql<number>`${projectPages.revision}`.as('page_revision'),
        name: sql<string>`${projectPages.name}`.as('name'),
        document: field('document').as('page_document'),
        title: sql<string>`nullif(${field('title')}, '')`.as('title'),
        description: sql<string>`nullif(${field('description')}, '')`.as(
          'description',
        ),
        actorId: sql<string>`${actorId}`.as('actor_id'),
        autosaveStartedAt: sql<null>`NULL`.as('autosave_started_at'),
        createdAt: sql<Date>`${now.getTime()}`.as('created_at'),
      })
      .from(draftChanges)
      .innerJoin(projectPages, eq(projectPages.id, draftChanges.resourceId))
      .where(accepted(pages)),
  );
}
