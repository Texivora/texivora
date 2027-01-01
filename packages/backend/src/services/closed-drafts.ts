import type { Database as Db } from '@texivora/database';
import {
  closedDraftChanges,
  closedDrafts,
  draftChanges,
  drafts,
} from '@texivora/database/schema';
import { and, eq, inArray, lte, type SQL, sql } from 'drizzle-orm';
import type { DraftedAction } from './draft-actions';
import { draftedAppName } from './draft-records';
import type { DraftKind } from './draft-store';
import type { Execution } from './execution';

/** How long a person can look back at a draft they discarded. */
const discardedFor = 30 * 24 * 60 * 60 * 1000;

/** What the first change of a draft says that it is. */
const draftKinds = ['app', 'edits', 'theme'] as const;

export type Closing = {
  /** One for each time, as a draft can be accepted in parts. */
  id: string;
  draftId: string;
  outcome: 'accepted' | 'discarded';
  /** Whether an agent saves it by itself. */
  byAgent: boolean;
  executionId: string;
  now: Date;
};

/** Says who closes a draft in this request, and when. */
export function closingIn(
  { id: executionId, agent }: Execution['Service'],
  draftId: string,
  outcome: Closing['outcome'],
  now: Date,
): Closing {
  return {
    id: crypto.randomUUID(),
    draftId,
    outcome,
    byAgent: Boolean(agent),
    executionId,
    now,
  };
}

/** The ID of what a change is about, which the kind says where to find. */
const resource = sql`${draftChanges.resourceId}`;

/**
 * What the project has where a change goes, for what only keeps its newest
 * revision. Something new has nothing before it.
 */
const savedBefore = sql<string | null>`CASE ${draftChanges.kind}
  WHEN 'page' THEN (SELECT json_object('slug', slug) FROM project_pages WHERE id = ${resource})
  WHEN 'collection' THEN (SELECT json_object('name', name, 'slug', slug, 'fields', json(fields)) FROM project_collections WHERE id = ${resource})
  WHEN 'item' THEN (SELECT json_object('collectionId', collection_id, 'slug', slug, 'values', json(draft), 'published', json(CASE WHEN published IS NULL THEN 'false' ELSE 'true' END)) FROM collection_items WHERE id = ${resource} AND environment = 'live')
  WHEN 'name' THEN (SELECT json_object('name', name) FROM project_parts WHERE id = (SELECT resource_id FROM draft_changes app WHERE app.draft_id = ${draftChanges.draftId} AND app.kind = 'edits'))
  WHEN 'redirects' THEN (SELECT json_group_array(json_object('source', source, 'target', target)) FROM site_redirects JOIN part_targets ON part_targets.id = site_redirects.target_id WHERE part_targets.platform = 'site' AND part_targets.part_id = (SELECT resource_id FROM draft_changes app WHERE app.draft_id = ${draftChanges.draftId} AND app.kind = 'edits'))
END`;

/** The revision that saving a change makes, of what keeps all of them. */
const nextRevision = sql<
  number | null
>`CASE CASE ${draftChanges.kind} WHEN 'removal' THEN ${draftChanges.document} ->> '$.kind' ELSE ${draftChanges.kind} END
  WHEN 'page' THEN CASE WHEN ${draftChanges.kind} = 'page' THEN coalesce((SELECT revision FROM project_pages WHERE id = ${resource}), 0) + 1 END
  WHEN 'theme' THEN ${draftChanges.revision} + 1
  WHEN 'component' THEN coalesce((SELECT revision FROM project_components WHERE application_id = ${drafts.applicationId}), 0) + 1
  WHEN 'variable' THEN coalesce((SELECT revision FROM project_variables WHERE application_id = ${drafts.applicationId}), 0) + 1
END`;

/** The draft itself, with what became of it. */
function insertClosed(
  db: Db,
  { id, draftId, outcome, byAgent, executionId, now }: Closing,
) {
  return db.insert(closedDrafts).select(
    db
      .select({
        id: sql<string>`${id}`.as('closed_id'),
        draftId: drafts.id,
        applicationId: drafts.applicationId,
        ownerId: drafts.ownerId,
        agentId: drafts.agentId,
        kind: sql<(typeof draftKinds)[number]>`${draftChanges.kind}`.as(
          'draft_kind',
        ),
        resourceId: draftChanges.resourceId,
        name: sql<string | null>`${draftedAppName}`.as('app_name'),
        outcome: sql<Closing['outcome']>`${outcome}`.as('outcome'),
        byAgent: sql<boolean>`${byAgent ? 1 : 0}`.as('by_agent'),
        executionId: sql<string>`${executionId}`.as('execution_id'),
        createdAt: drafts.createdAt,
        closedAt: sql<Date>`${now.getTime()}`.as('closed_at'),
      })
      .from(drafts)
      .innerJoin(
        draftChanges,
        and(
          eq(draftChanges.draftId, drafts.id),
          inArray(draftChanges.kind, [...draftKinds]),
        ),
      )
      .where(eq(drafts.id, draftId)),
  );
}

/**
 * Keeps what a person decided on, or an agent saved by itself. It goes into
 * the same write, before that changes or deletes anything. `which` leaves out
 * what stays in the draft.
 */
export function closeDraft(
  db: Db,
  closing: Closing,
  which: SQL | undefined = undefined,
) {
  const { id, draftId, outcome } = closing;
  const isAccepted = outcome === 'accepted';

  return [
    insertClosed(db, closing),
    db.insert(closedDraftChanges).select(
      db
        .select({
          closedId: sql<string>`${id}`.as('closed_id'),
          kind: draftChanges.kind,
          resourceId: draftChanges.resourceId,
          name: sql<
            string | null
          >`coalesce(${draftChanges.document} ->> '$.name', ${draftChanges.document} ->> '$.slug')`.as(
            'change_name',
          ),
          revision: sql<
            number | null
          >`${isAccepted ? nextRevision : sql`NULL`}`.as('saved_revision'),
          // That revision has the whole theme, and a page without its address.
          document: sql<
            string | null
          >`${isAccepted ? sql`CASE ${draftChanges.kind} WHEN 'page' THEN json_object('slug', ${draftChanges.document} ->> '$.slug') WHEN 'theme' THEN NULL ELSE ${draftChanges.document} END` : sql`${draftChanges.document}`}`.as(
            'change_document',
          ),
          before: sql<string | null>`${savedBefore}`.as('saved_before'),
        })
        .from(draftChanges)
        .innerJoin(drafts, eq(drafts.id, draftChanges.draftId))
        .where(
          and(
            eq(draftChanges.draftId, draftId),
            // What a new app or changes to one are is in the draft's own row.
            sql`${draftChanges.kind} NOT IN ('app', 'edits')`,
            which,
          ),
        )
        .orderBy(sql`${draftChanges}.rowid`),
    ),
  ] as const;
}

/**
 * Adds what plugins did once the rest was saved, while the draft is there. They
 * can be all that was accepted.
 */
export function closeActions(
  db: Db,
  closing: Closing,
  actions: readonly DraftedAction[],
) {
  const kind: DraftKind = 'action';

  return [
    insertClosed(db, closing).onConflictDoNothing(),
    db.insert(closedDraftChanges).values(
      actions.map(
        ({ id, revision: _, writes: __, startedAt: ___, ...document }) => ({
          closedId: closing.id,
          kind,
          resourceId: id,
          name: document.name,
          document: JSON.stringify(document),
        }),
      ),
    ),
  ];
}

/** Deletes drafts that were discarded a while ago. Accepted ones stay. */
export function forgetDiscarded(db: Db, now: Date) {
  return db
    .delete(closedDrafts)
    .where(
      and(
        eq(closedDrafts.outcome, 'discarded'),
        lte(closedDrafts.closedAt, new Date(now.getTime() - discardedFor)),
      ),
    );
}
