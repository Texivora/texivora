import type { Database } from '@texivora/database';
import { draftChanges, drafts } from '@texivora/database/schema';
import {
  type Component,
  draftActions,
  type ProjectTheme,
  type Variable,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, desc, eq, gt, lte, notInArray, type SQL, sql } from 'drizzle-orm';
import { isInProject, ownsProject } from './ownership';

/** How long a draft waits for the person it is for. */
const lifetime = 7 * 24 * 60 * 60 * 1000;
/** How many drafts of a kind one person keeps in a project. */
const maximumDrafts = 20;

/** A component of a draft: a new one, or changes to one of the project. */
export type DraftedComponent = Component & {
  /** The version of the project's own that was changed. A new one has none. */
  base?: string | undefined;
  /** Whether its scope is known too, as for how something was. */
  hasOwnScope?: true | undefined;
};

/** A variable of a draft, in the same way. */
export type DraftedVariable = Variable &
  Pick<DraftedComponent, 'base' | 'hasOwnScope'>;

/** A collection of a draft, with the saved revision that was changed. */
export type DraftedCollection = QueryCollection & {
  base?: number | undefined;
};

/** What a draft has for the pages of its app to use, and what it deletes. */
export type Drafted = {
  draftId: string;
  components: readonly DraftedComponent[];
  collections: readonly DraftedCollection[];
  variables: readonly DraftedVariable[];
  removed: readonly { id: string }[];
  /** Another theme than the saved one, to look at how something was. */
  theme?: ProjectTheme | undefined;
};

/**
 * What the app of a draft is called: a new one as the draft says, and one the
 * project has as it is called now.
 */
export const draftedAppName = sql<
  string | null
>`coalesce((SELECT name FROM project_parts WHERE id = ${draftChanges.resourceId} AND ${draftChanges.kind} = 'edits'), ${draftChanges.document} ->> '$.name')`;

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
 * The drafts of apps among them. A new app is for the owner, who can add it to
 * the project, and changes to one that is there for anyone who designs in it.
 */
export function openAppDrafts(ownerId: string, projectId: string): SQL {
  return sql`${openDrafts(ownerId, projectId)} AND (${ownsProject(ownerId, projectId)} OR (${isInProject(ownerId, projectId)} AND EXISTS (SELECT 1 FROM draft_changes WHERE draft_id = ${drafts}.id AND kind = 'edits')))`;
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
