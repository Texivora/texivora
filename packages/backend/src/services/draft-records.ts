import type { Database } from '@texivora/database';
import { draftChanges, drafts } from '@texivora/database/schema';
import type { Component, Variable } from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, desc, eq, gt, lte, notInArray, type SQL, sql } from 'drizzle-orm';

/** How long a draft waits for the person it is for. */
const lifetime = 7 * 24 * 60 * 60 * 1000;
/** How many drafts of a kind one person keeps in a project. */
const maximumDrafts = 20;

/** What only a draft has, for the pages of its app to use. */
export type Drafted = {
  draftId: string;
  components: readonly Component[];
  collections: readonly QueryCollection[];
  variables: readonly Variable[];
};

/** When a draft that changes now stops waiting. */
export function draftExpiry(now: Date) {
  return new Date(now.getTime() + lifetime);
}

/** When a draft that stops waiting then was last changed. */
export function draftChangedAt(expiresAt: Date) {
  return new Date(expiresAt.getTime() - lifetime);
}

/** The drafts a person can open in a project. Nobody else sees them. */
export function openDrafts(ownerId: string, projectId: string): SQL {
  return sql`${and(
    eq(drafts.ownerId, ownerId),
    eq(drafts.applicationId, projectId),
    gt(drafts.expiresAt, new Date()),
  )}`;
}

/**
 * Keeps a new draft with its changes, the first of which says what kind of
 * draft it is. The person's oldest ones of that kind make room for it.
 */
export function insertDraft(
  db: Database,
  draft: {
    id: string;
    projectId: string;
    ownerId: string;
    agentId: string;
    now: Date;
  },
  changes: readonly [
    Omit<typeof draftChanges.$inferInsert, 'draftId'>,
    ...Omit<typeof draftChanges.$inferInsert, 'draftId'>[],
  ],
) {
  const { id, projectId, ownerId, agentId, now } = draft;
  const alike = and(
    eq(drafts.ownerId, ownerId),
    eq(drafts.applicationId, projectId),
    sql`EXISTS (SELECT 1 FROM draft_changes WHERE draft_id = ${drafts}.id AND kind = ${changes[0].kind})`,
  );

  return [
    db.delete(drafts).where(lte(drafts.expiresAt, now)),
    db.insert(drafts).values({
      id,
      applicationId: projectId,
      ownerId,
      agentId,
      createdAt: now,
      expiresAt: draftExpiry(now),
    }),
    db
      .insert(draftChanges)
      .values(changes.map((change) => ({ ...change, draftId: id }))),
    db
      .delete(drafts)
      .where(
        and(
          alike,
          notInArray(
            drafts.id,
            db
              .select({ id: drafts.id })
              .from(drafts)
              .where(alike)
              .orderBy(desc(drafts.createdAt), desc(sql`rowid`))
              .limit(maximumDrafts),
          ),
        ),
      ),
  ] as const;
}
