import { createHash } from 'node:crypto';
import type { Database as Db } from '@texivora/database';
import {
  auditEvents,
  draftChanges,
  draftFiles,
  drafts,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  collectionFields,
  collectionName,
  collectionSlug,
  component,
  draftActions,
  PageEditError,
  pageAddress,
  pageAddressSlug,
  pageDocument,
  pageName,
  type RequiredActions,
  variable,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, asc, eq, inArray, or, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { type Closing, closingIn } from './closed-drafts';
import { Database } from './database';
import {
  type Drafted,
  type DraftedComponent,
  type DraftedVariable,
  draftExpiry,
  openAppDrafts,
} from './draft-records';
import { Execution } from './execution';
import { type HiddenContent, readHidden, seesPage } from './hidden-content';
import { parseInput } from './input';
import { isInProject } from './ownership';
import { shownPageName } from './saved-pages';

/** How often a change is made again when another one was saved first. */
const maximumTries = 3;

// Not strict, as a draft can still have the title and description that pages
// had of their own before plugins kept them.
export const draftedPage = z.object({
  name: pageName,
  // As it is saved, which for a page made for each item says so.
  slug: z
    .string()
    .refine((slug) => pageAddress.safeParse(pageAddressSlug(slug)).success)
    .nullable(),
  document: pageDocument,
  // The saved revision it started from, for a page the app has already.
  base: z.int().positive().optional(),
});
export const draftedCollection = z.strictObject({
  name: collectionName,
  slug: collectionSlug,
  fields: collectionFields,
  // The saved revision it started from, for one the project has already.
  base: z.int().positive().optional(),
});
/**
 * A new one is offered only in the draft's app and a changed one where it is
 * already, so their scope is not kept. The same goes for variables.
 */
export const draftedComponent = component
  .omit({ id: true, scope: true })
  .extend({
    // What the project had when it was changed. A new one has none.
    base: z.string().max(100).optional(),
  });
export const draftedVariable = variable.omit({ id: true, scope: true }).extend({
  base: z.string().max(100).optional(),
});

/** Something of the project that a draft deletes, with all it takes to say so. */
export const draftedRemoval = z.strictObject({
  kind: z.enum([
    'page',
    'component',
    'collection',
    'item',
    'variable',
    'image',
  ]),
  name: z.string(),
  // What the project had when it was removed.
  base: z.string().max(100),
  // For an item, the one it is in.
  collectionId: z.uuid().optional(),
});

type Revised = { id: string; revision: number };
/** What a draft can hold besides the app itself. */
export type DraftKind =
  | 'page'
  | 'component'
  | 'collection'
  | 'item'
  | 'variable'
  | 'image'
  // All of them at once, since they have no ID of their own.
  | 'redirects'
  // What the app is called from then on, for one the project has.
  | 'name'
  // Whatever of the project it deletes, which says what that is.
  | 'removal'
  // Something a plugin does once it is accepted.
  | 'action';
export type DraftPage = z.infer<typeof draftedPage> & Revised;
export type DraftComponent = DraftedComponent & Revised;
export type DraftCollection = z.infer<typeof draftedCollection> &
  QueryCollection &
  Revised;
export type DraftVariable = DraftedVariable & Revised;
export type DraftRemoval = z.infer<typeof draftedRemoval> & Revised;
/** What a draft has for its pages to use, with the revision of each. */
export type DraftContents = Pick<Drafted, 'draftId'> & {
  components: DraftComponent[];
  collections: DraftCollection[];
  variables: DraftVariable[];
  removed: DraftRemoval[];
};

/**
 * What a draft holds, by the revision of each thing in it. A person accepts
 * the version they looked at.
 */
export function versionOf(
  changes: readonly { id: string; revision: number | string }[],
) {
  return createHash('sha256')
    .update(changes.map(({ id, revision }) => `${id}:${revision}`).join(' '))
    .digest('hex');
}

/** Whether a draft still holds exactly what was read. */
export function draftUnchanged({ id, app }: Pick<Draft, 'id' | 'app'>) {
  return sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${id} AND kind = ${app.kind} AND revision = ${app.revision})`;
}

/**
 * Counts one more change in the revision of a draft's app. Something taken out
 * and added again starts from its first revision, so its own cannot tell a
 * draft from the one that a person looked at.
 */
export function countChange(db: Db, draftId: string) {
  return db
    .update(draftChanges)
    .set({ revision: sql`${draftChanges.revision} + 1` })
    .where(
      and(
        eq(draftChanges.draftId, draftId),
        inArray(draftChanges.kind, ['app', 'edits']),
      ),
    );
}

/** One change of a draft. */
export function changeOf(draftId: string, kind: DraftKind, id: string) {
  return and(
    eq(draftChanges.draftId, draftId),
    eq(draftChanges.kind, kind),
    eq(draftChanges.resourceId, id),
  )!;
}

/** Whether a change of a draft is still the one that was read. */
export function changeUnchanged(
  draftId: string,
  kind: DraftKind,
  { id, revision }: Revised,
) {
  return sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${changeOf(draftId, kind, id)} AND revision = ${revision})`;
}

/** Whether a draft has room for `count` more of a kind. */
export function roomInDraft(
  draftId: string,
  kind: DraftKind,
  limit: number,
  count = 1,
) {
  return sql`(SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = ${kind}) <= ${limit - count}`;
}

/** Why an agent leaves a change to the person, for one that is outdated. */
export const savedSince =
  'Someone saved it again since you started, and this would replace that.';

/** Tells an agent, or the person, what a draft cannot do. */
export function refuse(problem: string) {
  return Effect.fail(new PageEditError({ problem }));
}

/** Refuses to change something that the draft deletes. */
export function requireKept({ removed }: Pick<Draft, 'removed'>, id: string) {
  const removal = removed.find((item) => item.id === id);

  return removal
    ? refuse(
        `This draft deletes ${removal.name}. Take that back with undo_change first.`,
      )
    : Effect.void;
}

/** Why something other parts of a draft use cannot be taken out of it. */
function stillUsed(kind: DraftKind, names: string) {
  switch (kind) {
    case 'page':
      return `Others link to this page. Change their links first: ${names}.`;
    case 'component':
      return `Others have copies of this component. Remove those first: ${names}.`;
    default:
      return `Others use this ${kind}. Change them first: ${names}.`;
  }
}

/**
 * Reads and writes the drafts of apps: new ones, and changes to those that are
 * there. Everything in one has the ID it will be saved with, so what is in it
 * can already refer to the rest.
 */
/**
 * Whether someone can see a change of a draft. A page can be hidden from them
 * after it was drafted. An app can have the ID of its first page, so only what
 * is about a page counts.
 */
export function seesChange(hidden: HiddenContent) {
  return sql`((${draftChanges.kind} <> 'page' AND NOT (${draftChanges.kind} = 'removal' AND ${draftChanges.document} ->> '$.kind' = 'page')) OR ${seesPage(hidden, sql`${draftChanges.resourceId}`)})`;
}

const makeDraftStore = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const checkpoint = yield* Checkpoint;

  /**
   * Who asks, for a project they design in. Which drafts they can open there
   * is up to the draft.
   */
  const scope = Effect.fnUntraced(function* (
    projectId: string,
    actions: RequiredActions = draftActions,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, actions);
    const audit = (operation: string) =>
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation,
        executionId: execution.id,
        agentId: execution.agent?.id,
      });
    const closing = (draftId: string, outcome: Closing['outcome'], now: Date) =>
      closingIn(execution, draftId, outcome, now);

    return {
      actor,
      project,
      audit,
      /** What says who closes a draft, to keep it with `closeDraft`. */
      closing,
      authorized: isInProject(actor.id, projectId),
    };
  });

  /** An agent writes drafts, and only a person decides what becomes of one. */
  const requireAgent = Effect.suspend(() =>
    execution.agent
      ? Effect.succeed(execution.agent)
      : Effect.fail(new AccessDeniedError(undefined)),
  );
  const requirePerson = Effect.suspend(() =>
    execution.agent
      ? Effect.fail(new AccessDeniedError(undefined))
      : Effect.void,
  );

  const hiddenFor = (projectId: string) =>
    readHidden(projectId).pipe(Effect.provideService(Checkpoint, checkpoint));

  /** What a draft holds, without the documents themselves. */
  const readDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    const hidden = yield* hiddenFor(projectId);
    const changes = yield* query(() =>
      db
        .select({
          kind: draftChanges.kind,
          id: draftChanges.resourceId,
          revision: draftChanges.revision,
          name: sql<string>`json_extract(${draftChanges.document}, '$.name')`,
          /** What it was made from, unless it is new. */
          base: sql<
            string | number | null
          >`json_extract(${draftChanges.document}, '$.base')`,
          isNew:
            sql<boolean>`json_extract(${draftChanges.document}, '$.base') IS NULL`.mapWith(
              Boolean,
            ),
          agentId: drafts.agentId,
          expiresAt: drafts.expiresAt,
        })
        .from(draftChanges)
        .innerJoin(drafts, eq(drafts.id, draftChanges.draftId))
        .where(
          and(
            eq(drafts.id, draftId),
            openAppDrafts(actor.id, projectId),
            seesChange(hidden),
          ),
        )
        .orderBy(asc(sql`${draftChanges}.rowid`)),
    );
    const app = changes.find(({ kind }) => kind === 'app' || kind === 'edits');

    if (!app) {
      return yield* Effect.fail(new AppDraftError({ reason: 'missing' }));
    }

    function ofKind(wanted: DraftKind) {
      return changes.filter(({ kind }) => kind === wanted);
    }

    return {
      id: draftId,
      app,
      /** Whether the project has the app already. */
      edits: app.kind === 'edits',
      pages: ofKind('page'),
      components: ofKind('component'),
      collections: ofKind('collection'),
      items: ofKind('item'),
      variables: ofKind('variable'),
      images: ofKind('image'),
      redirects: ofKind('redirects')[0],
      renamed: ofKind('name')[0],
      removed: ofKind('removal'),
      actions: ofKind('action'),
      changes,
      version: versionOf(changes),
    };
  });

  /** The draft's documents of some kinds in the order they were made. */
  function readDocuments(
    draftId: string,
    kinds: DraftKind[],
    resourceId?: string,
  ) {
    return query(() =>
      db
        .select({
          kind: draftChanges.kind,
          id: draftChanges.resourceId,
          revision: draftChanges.revision,
          document: draftChanges.document,
          projectId: drafts.applicationId,
        })
        .from(draftChanges)
        .innerJoin(drafts, eq(drafts.id, draftChanges.draftId))
        .where(
          and(
            eq(draftChanges.draftId, draftId),
            inArray(draftChanges.kind, kinds),
            resourceId ? eq(draftChanges.resourceId, resourceId) : undefined,
          ),
        )
        .orderBy(asc(sql`${draftChanges}.rowid`)),
    );
  }

  const readPages = Effect.fnUntraced(function* (
    draftId: string,
    pageId?: string,
  ) {
    const rows = yield* readDocuments(draftId, ['page'], pageId);
    const [first] = rows;

    if (!first) {
      return [];
    }

    const { pages: hidden } = yield* hiddenFor(first.projectId);
    const seen = rows.filter(({ id }) => !hidden.includes(id));

    return yield* Effect.forEach(seen, ({ id, revision, document }) =>
      parseInput(draftedPage, JSON.parse(document)).pipe(
        Effect.map((page): DraftPage => ({ ...page, id, revision })),
      ),
    );
  });

  /** What this draft has for its pages to use, and what it deletes. */
  const readDrafted = Effect.fnUntraced(function* (
    draftId: string,
    partId: string,
  ) {
    const rows = yield* readDocuments(draftId, [
      'component',
      'collection',
      'variable',
      'removal',
    ]);
    const components: DraftComponent[] = [];
    const collections: DraftCollection[] = [];
    const variables: DraftVariable[] = [];
    const removed: DraftRemoval[] = [];

    for (const { kind, id, revision, document } of rows) {
      const stored = JSON.parse(document);

      if (kind === 'component') {
        components.push({
          ...(yield* parseInput(draftedComponent, stored)),
          id,
          revision,
          scope: { apps: [partId] },
        });
      }

      if (kind === 'collection') {
        collections.push({
          ...(yield* parseInput(draftedCollection, stored)),
          id,
          revision,
        });
      }

      if (kind === 'variable') {
        variables.push({
          ...(yield* parseInput(draftedVariable, stored)),
          id,
          revision,
          scope: { project: false, apps: [partId], pages: [] },
        });
      }

      if (kind === 'removal') {
        removed.push({
          ...(yield* parseInput(draftedRemoval, stored)),
          id,
          revision,
        });
      }
    }

    return {
      draftId,
      components,
      collections,
      variables,
      removed,
    } satisfies DraftContents;
  });

  /**
   * Writes a change to a draft. The guard is what the change depends on, and
   * fails when another one was saved since it was read.
   */
  const writeDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    guard: SQL,
    statements: readonly BatchItem<'sqlite'>[],
  ) {
    const { actor, audit, authorized } = yield* scope(projectId);
    const expiresAt = draftExpiry(new Date());

    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${guard}`,
      [
        db.update(drafts).set({ expiresAt }).where(eq(drafts.id, draftId)),
        countChange(db, draftId),
        ...statements,
        audit('app_draft.changed'),
      ],
    );
  });

  /**
   * Adds something to a draft, while the draft has room for it and does not
   * delete it.
   */
  function insertChange(
    projectId: string,
    draftId: string,
    { kind, id, document }: { kind: DraftKind; id: string; document: object },
    guard: SQL,
    /** What else changes with it. */
    others: readonly BatchItem<'sqlite'>[] = [],
  ) {
    const isKept = sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${changeOf(draftId, 'removal', id)})`;

    return writeDraft(projectId, draftId, sql`${guard} AND ${isKept}`, [
      db.insert(draftChanges).values({
        draftId,
        kind,
        resourceId: id,
        revision: 1,
        document: JSON.stringify(document),
      }),
      ...others,
    ]);
  }

  /** Replaces something in a draft, if it still is what was read. */
  const updateChange = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    kind: DraftKind,
    saved: Revised,
    document: object,
    guard: SQL = sql`TRUE`,
    others: readonly BatchItem<'sqlite'>[] = [],
  ) {
    const revision = saved.revision + 1;

    yield* writeDraft(
      projectId,
      draftId,
      sql`${changeUnchanged(draftId, kind, saved)} AND ${guard}`,
      [
        db
          .update(draftChanges)
          .set({ revision, document: JSON.stringify(document) })
          .where(changeOf(draftId, kind, saved.id)),
        ...others,
      ],
    );

    return revision;
  });

  /** Tries again when another change was saved while this one was made. */
  function retried<A, E, R>(change: Effect.Effect<A, E, R>) {
    return change.pipe(
      Effect.retry({
        times: maximumTries - 1,
        while: (error) => error instanceof AccessDeniedError,
      }),
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        () => Effect.fail(new AppDraftError({ reason: 'busy' })),
      ),
    );
  }

  /**
   * Takes something out of a draft, unless something else in it still needs
   * it. A collection goes with its items. What the project has already only
   * loses its changes.
   */
  const removeChange = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    kind: DraftRemoval['kind'],
    resourceId: string,
  ) {
    yield* requireAgent;
    yield* scope(projectId);

    yield* retried(
      Effect.gen(function* () {
        const { edits, changes, pages } = yield* readDraft(projectId, draftId);
        const removed = changes.find(
          (item) => item.kind === kind && item.id === resourceId,
        );

        if (!removed) {
          return yield* Effect.fail(new AppDraftError({ reason: kind }));
        }

        if (kind === 'page' && !edits && pages.length === 1) {
          return yield* Effect.fail(new AppDraftError({ reason: 'last' }));
        }

        const itsItems = sql`${draftChanges.draftId} = ${draftId} AND ${draftChanges.kind} = 'item' AND ${draftChanges.document} ->> '$.collectionId' = ${resourceId}`;
        const stays = !removed.isNew;
        const using = sql`${!stays} AND ${draftChanges.draftId} = ${draftId} AND ${draftChanges.resourceId} <> ${resourceId} AND instr(${draftChanges.document}, ${resourceId}) > 0 AND NOT (${itsItems})`;
        const { pages: hiddenPages } = yield* hiddenFor(projectId);
        const users = yield* query(() =>
          db
            .select({
              id: draftChanges.resourceId,
              kind: draftChanges.kind,
              // An item has an address instead of a name.
              name: sql<string>`coalesce(${draftChanges.document} ->> '$.name', ${draftChanges.document} ->> '$.slug')`,
            })
            .from(draftChanges)
            .where(using)
            .orderBy(asc(sql`${draftChanges}.rowid`)),
        );

        if (users.length > 0) {
          return yield* Effect.fail(
            new PageEditError({
              problem: stillUsed(
                kind,
                users
                  .map((user) =>
                    shownPageName({
                      name: user.name,
                      hidden:
                        user.kind === 'page' && hiddenPages.includes(user.id),
                    }),
                  )
                  .join(', '),
              ),
            }),
          );
        }

        yield* writeDraft(
          projectId,
          draftId,
          sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${using}) AND (${kind} <> 'page' OR ${edits} OR (SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page') > 1)`,
          [
            db
              .delete(draftChanges)
              .where(or(changeOf(draftId, kind, resourceId), itsItems)),
            // Without its draft, a file is deleted soon.
            ...(kind === 'image'
              ? [
                  db
                    .update(draftFiles)
                    .set({ draftId: null })
                    .where(eq(draftFiles.id, resourceId)),
                ]
              : []),
          ],
        );
      }),
    );
  });

  return {
    scope,
    requireAgent,
    requirePerson,
    readDraft,
    readDocuments,
    readPages,
    readDrafted,
    writeDraft,
    insertChange,
    updateChange,
    retried,
    removeChange,
  };
});

export class DraftStore extends Context.Service<DraftStore>()(
  '@texivora/backend/DraftStore',
  { make: makeDraftStore },
) {
  static layer = Layer.effect(DraftStore, DraftStore.make);
}

/** What a draft holds, without the documents themselves. */
export type Draft = Effect.Success<
  ReturnType<DraftStore['Service']['readDraft']>
>;
