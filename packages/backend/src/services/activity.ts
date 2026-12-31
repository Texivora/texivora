import { decidesAccess } from '@texivora/core-plugin/features';
import {
  auditEvents,
  closedDraftChanges,
  closedDrafts,
  componentRevisions,
  pageRevisions,
  partTargets,
  projectParts,
  projectReleases,
  themeRevisions,
  user,
  variableRevisions,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  activityReaders,
  pageReaders,
  type RequiredActions,
} from '@texivora/kernel';
import {
  and,
  desc,
  eq,
  inArray,
  lte,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { findApprovedAgent } from '../agents/approved';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { readHidden, seesPage } from './hidden-content';
import { IncludedServers } from './included-servers';

/** How many entries one request reads. */
const pageSize = 50;
/** How many of its changes a draft names in the list. */
const namedChanges = 3;

/**
 * What the audit says that shows as an entry. Saved pages, components, themes,
 * variables and releases are read from what was saved, which says more. Who can
 * open the project, and how it looks to one person, are not changes to it.
 */
export const activityEvents = [
  'project.created',
  'application.created',
  'application.updated',
  'project.unpublished',
  'project.address_changed',
  'project.release_restored',
  'project.auto_publish_enabled',
  'project.auto_publish_disabled',
  'part.added',
  'part.archived',
  'part.restored',
  'part.renamed',
  'part.copied',
  'page.deleted',
  'page.restored',
  'collection.created',
  'collection.saved',
  'collection.deleted',
  'collection.field_erased',
  'item.created',
  'item.saved',
  'item.published',
  'item.unpublished',
  'item.deleted',
  'items.deleted',
  'items.reordered',
  'items.sampled',
  'items.copied',
  'project_asset.uploaded',
  'project_asset.deleted',
  'plugin.installed',
  'plugin.removed',
  'site_domain.added',
  'site_domain.removed',
  'site_redirect.saved',
  'site_redirect.removed',
  // Drafts from before they were kept.
  'app_draft.accepted',
  'app_draft.edits_accepted',
] as const;
export type ActivityEvent = (typeof activityEvents)[number];

/** Where the next entries start: after the last one that was read. */
export type ActivityCursor = { at: number; key: string };

type Happened = {
  key: string;
  at: Date;
  /** Nobody is known for what was saved before that was recorded. */
  person: string | null;
  /** The agent that did it for that person, or proposed it. */
  agent: string | null;
};

type Change =
  | { kind: 'page'; pageId: string; name: string; revision: number }
  | { kind: 'components' | 'theme' | 'variables'; revision: number }
  | { kind: 'release'; number: number; app: string | null }
  | {
      kind: 'draft';
      id: string;
      draft: 'theme' | 'app' | 'edits';
      name: string | null;
      outcome: 'accepted' | 'discarded';
      /** Whether the agent saved it by itself. */
      byAgent: boolean;
      /** The first few of what it changed, and how many there are. */
      changes: { kind: string; name: string | null; isRemoved: boolean }[];
      changeCount: number;
    }
  | {
      kind: 'event';
      event: ActivityEvent;
      /** The page that was deleted or recovered, for who can know of it. */
      page: { id: string; name: string } | null;
    }
  /** Something that a plugin did, in its own words. */
  | { kind: 'plugin'; plugin: string; label: string };

export type ActivityEntry = Happened & Change;

/** Newest first, and in the same order each time for what is as old. */
function byAge(
  one: Pick<Happened, 'at' | 'key'>,
  other: Pick<Happened, 'at' | 'key'>,
) {
  if (one.at.getTime() !== other.at.getTime()) {
    return other.at.getTime() - one.at.getTime();
  }

  // As the database compares them.
  return other.key > one.key ? 1 : -1;
}

/** One entry, those after one, or else the newest ones. */
type Wanted = { only: string } | { after: ActivityCursor } | undefined;

/** What to read of one of the sources, by its time and its key. */
function pageOf(createdAt: SQLWrapper, key: SQL<string>, wanted: Wanted) {
  const order = [desc(createdAt), desc(key)];

  if (!wanted) {
    return { where: undefined, order };
  }

  return {
    where:
      'only' in wanted
        ? sql`${key} = ${wanted.only}`
        : // The first part is for the index.
          sql`${createdAt} <= ${wanted.after.at} AND (${createdAt}, ${key}) < (${wanted.after.at}, ${wanted.after.key})`,
    order,
  };
}

/**
 * What someone has to be able to do to know of things of a kind, as anywhere
 * else in Studio. Everyone who can open a project sees the others.
 */
const kindReaders: Record<string, RequiredActions> = {
  // Links of items name the pages they lead to.
  page: { anyOf: [...pageReaders.anyOf, 'editor.editItems'] },
  // One can be a draft that no site shows.
  item: 'editor.editItems',
  redirects: 'workspace.editRedirects',
};

/** What the actor can't see of a project, as single things and as kinds. */
export const readUnseen = Effect.fnUntraced(function* (projectId: string) {
  const checkpoint = yield* Checkpoint;
  const hidden = yield* readHidden(projectId);
  const kinds = yield* Effect.filter(
    Object.entries(kindReaders),
    ([, needed]) =>
      checkpoint
        .allows(projectId, needed)
        .pipe(Effect.map((isAllowed) => !isAllowed)),
  );

  return { hidden, kinds: kinds.map(([kind]) => kind) };
});
type Unseen = Effect.Success<ReturnType<typeof readUnseen>>;

/** What a change of a kept draft is about, also when it deletes that. */
const changedKind = sql<string>`CASE ${closedDraftChanges.kind} WHEN 'removal' THEN ${closedDraftChanges.document} ->> '$.kind' ELSE ${closedDraftChanges.kind} END`;

/** Whether someone can see what a kept draft changed. */
function seesClosedChange({ hidden, kinds }: Unseen) {
  return sql`(${changedKind} NOT IN (SELECT value FROM json_each(${JSON.stringify(kinds)})) AND (${changedKind} <> 'page' OR ${seesPage(hidden, sql`${closedDraftChanges.resourceId}`)}))`;
}

/**
 * What happened in a project, newest first. Everything that is saved already
 * says who saved it, so this reads that rather than keeping a list of its own.
 */
const makeActivity = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const applications = yield* Applications;
  const checkpoint = yield* Checkpoint;
  const servers = yield* IncludedServers;

  /** What each plugin can do in a project, by how the audit names it. */
  const pluginActions = new Map<string, { plugin: string; label: string }>(
    servers
      .filter(({ plugin }) => !decidesAccess(plugin))
      .flatMap(({ name, plugin }) =>
        Object.entries(plugin.actions ?? {}).map(
          ([action, { label }]) =>
            [`${name}.${action}`, { plugin: plugin.name, label }] as const,
        ),
      ),
  );

  function describeEvent(
    operation: string,
    page: { id: string; name: string } | null,
  ): Extract<Change, { kind: 'event' | 'plugin' }> {
    const done = pluginActions.get(operation);

    return done
      ? { kind: 'plugin', ...done }
      : { kind: 'event', event: operation as ActivityEvent, page };
  }

  /**
   * The revisions that accepted drafts became, as the draft already stands for
   * them. A removal says what it removes.
   */
  function drafted(
    projectId: string,
    kind: 'component' | 'variable' | 'theme',
  ) {
    return sql`(SELECT ${closedDraftChanges.revision} FROM ${closedDraftChanges} JOIN ${closedDrafts} ON ${closedDrafts.id} = ${closedDraftChanges.closedId} WHERE ${closedDrafts.applicationId} = ${projectId} AND ${closedDraftChanges.revision} IS NOT NULL AND ${changedKind} = ${kind})`;
  }

  /** The drafts that the actor can look back at. Discarded ones are private. */
  const readDrafts = Effect.fnUntraced(function* (
    projectId: string,
    actorId: string,
    wanted: Wanted,
  ) {
    const key = sql<string>`'draft:' || ${closedDrafts.id}`;
    const { where, order } = pageOf(closedDrafts.closedAt, key, wanted);

    return yield* query(() =>
      db
        .select({
          key,
          at: closedDrafts.closedAt,
          person: user.name,
          agentId: closedDrafts.agentId,
          id: closedDrafts.id,
          draft: closedDrafts.kind,
          name: closedDrafts.name,
          outcome: closedDrafts.outcome,
          byAgent: closedDrafts.byAgent,
        })
        .from(closedDrafts)
        .innerJoin(user, eq(user.id, closedDrafts.ownerId))
        .where(
          and(
            eq(closedDrafts.applicationId, projectId),
            or(
              eq(closedDrafts.outcome, 'accepted'),
              eq(closedDrafts.ownerId, actorId),
            ),
            where,
          ),
        )
        .orderBy(...order)
        .limit(pageSize + 1),
    );
  });

  const readPages = Effect.fnUntraced(function* (
    projectId: string,
    { hidden, kinds }: Unseen,
    wanted: Wanted,
  ) {
    if (kinds.includes('page')) {
      return [];
    }

    const { pageId, revision, createdAt } = pageRevisions;
    const key = sql<string>`'page:' || ${pageId} || ':' || ${revision}`;
    const { where, order } = pageOf(createdAt, key, wanted);
    const rows = yield* query(() =>
      db
        .select({
          key,
          at: createdAt,
          person: user.name,
          pageId,
          name: pageRevisions.name,
          revision,
        })
        .from(pageRevisions)
        .leftJoin(user, eq(user.id, pageRevisions.actorId))
        .where(
          and(
            eq(pageRevisions.applicationId, projectId),
            // The page that a project starts with, which nobody made.
            sql`NOT (${revision} = 1 AND ${pageRevisions.actorId} IS NULL)`,
            seesPage(hidden, sql`${pageId}`),
            sql`(${pageId}, ${revision}) NOT IN (SELECT ${closedDraftChanges.resourceId}, ${closedDraftChanges.revision} FROM ${closedDraftChanges} JOIN ${closedDrafts} ON ${closedDrafts.id} = ${closedDraftChanges.closedId} WHERE ${closedDrafts.applicationId} = ${projectId} AND ${closedDraftChanges.kind} = 'page' AND ${closedDraftChanges.revision} IS NOT NULL)`,
            where,
          ),
        )
        .orderBy(...order)
        .limit(pageSize + 1),
    );

    return rows.map((row) => ({ ...row, agent: null, kind: 'page' as const }));
  });

  /** The saved revisions of what the whole project shares. */
  const readShared = Effect.fnUntraced(function* (
    projectId: string,
    wanted: Wanted,
  ) {
    const sources = [
      {
        kind: 'components',
        table: componentRevisions,
        taken: drafted(projectId, 'component'),
      },
      {
        kind: 'variables',
        table: variableRevisions,
        taken: drafted(projectId, 'variable'),
      },
      {
        kind: 'theme',
        table: themeRevisions,
        taken: drafted(projectId, 'theme'),
      },
    ] as const;
    const all = yield* Effect.forEach(sources, ({ kind, table, taken }) => {
      const key = sql<string>`${sql.raw(`'${kind}:'`)} || ${table.revision}`;
      const { where, order } = pageOf(table.createdAt, key, wanted);

      return query(() =>
        db
          .select({
            key,
            at: table.createdAt,
            person: user.name,
            revision: table.revision,
          })
          .from(table)
          // Nobody saved the theme that a project starts with.
          .innerJoin(user, eq(user.id, table.actorId))
          .where(
            and(
              eq(table.applicationId, projectId),
              sql`${table.revision} NOT IN ${taken}`,
              where,
            ),
          )
          .orderBy(...order)
          .limit(pageSize + 1),
      ).pipe(
        Effect.map((rows) =>
          rows.map((row) => ({ ...row, agent: null, kind })),
        ),
      );
    });

    return all.flat();
  });

  const readReleases = Effect.fnUntraced(function* (
    projectId: string,
    wanted: Wanted,
  ) {
    const { createdAt } = projectReleases;
    const key = sql<string>`'release:' || ${projectReleases.id}`;
    const { where, order } = pageOf(createdAt, key, wanted);
    const rows = yield* query(() =>
      db
        .select({
          key,
          at: createdAt,
          person: user.name,
          number: projectReleases.number,
          app: projectParts.name,
        })
        .from(projectReleases)
        .innerJoin(user, eq(user.id, projectReleases.actorId))
        .leftJoin(partTargets, eq(partTargets.id, projectReleases.targetId))
        .leftJoin(projectParts, eq(projectParts.id, partTargets.partId))
        .where(and(eq(projectReleases.applicationId, projectId), where))
        .orderBy(...order)
        .limit(pageSize + 1),
    );

    return rows.map((row) => ({
      ...row,
      agent: null,
      kind: 'release' as const,
    }));
  });

  const readEvents = Effect.fnUntraced(function* (
    projectId: string,
    { hidden, kinds }: Unseen,
    wanted: Wanted,
  ) {
    const { createdAt, operation, resourceId } = auditEvents;
    const isKnown = kinds.includes('page')
      ? sql`FALSE`
      : sql`${operation} IN ('page.deleted', 'page.restored') AND ${seesPage(hidden, sql`${resourceId}`)}`;
    const key = sql<string>`'event:' || ${auditEvents.id}`;
    const { where, order } = pageOf(createdAt, key, wanted);
    const shown = JSON.stringify([...activityEvents, ...pluginActions.keys()]);
    const rows = yield* query(() =>
      db
        .select({
          key,
          at: createdAt,
          person: user.name,
          agentId: auditEvents.agentId,
          operation,
          resourceId,
          // Pages are deleted with the name they had last.
          pageName: sql<
            string | null
          >`CASE WHEN ${isKnown} THEN (SELECT name FROM page_revisions own WHERE own.page_id = ${resourceId} AND own.application_id = ${projectId} AND own.created_at <= ${createdAt} ORDER BY own.revision DESC LIMIT 1) END`,
        })
        .from(auditEvents)
        .innerJoin(user, eq(user.id, auditEvents.actorId))
        .where(
          and(
            eq(auditEvents.applicationId, projectId),
            sql`${operation} IN (SELECT value FROM json_each(${shown}))`,
            // What accepting a draft did is in the draft.
            sql`${auditEvents.executionId} NOT IN (SELECT ${closedDrafts.executionId} FROM ${closedDrafts} WHERE ${closedDrafts.applicationId} = ${projectId})`,
            where,
          ),
        )
        .orderBy(...order)
        .limit(pageSize + 1),
    );

    return rows.map(
      ({ agentId, operation: name, resourceId: id, pageName, ...row }) => ({
        ...row,
        agent: agentId && agentName(agentId),
        ...describeEvent(name, id && pageName ? { id, name: pageName } : null),
      }),
    );
  });

  /** What each draft changed, without what the actor can't see. */
  const readDraftChanges = Effect.fnUntraced(function* (
    ids: readonly string[],
    unseen: Unseen,
  ) {
    if (ids.length === 0) {
      return [];
    }

    const { closedId, kind, name } = closedDraftChanges;

    return yield* query(() =>
      db
        .select({
          closedId,
          kind: changedKind,
          name,
          isRemoved: sql`${kind} = 'removal'`.mapWith(Boolean),
          isSeen: sql`${seesClosedChange(unseen)}`.mapWith(Boolean),
        })
        .from(closedDraftChanges)
        .where(inArray(closedId, [...ids]))
        .orderBy(sql`${closedDraftChanges}.rowid`),
    );
  });

  /** What is wanted of every source that the actor can see, newest first. */
  const read = Effect.fnUntraced(function* (projectId: string, wanted: Wanted) {
    const actor = yield* Actor;
    yield* applications.requireApplication(projectId, activityReaders);
    const unseen = yield* readUnseen(projectId).pipe(
      Effect.provideService(Checkpoint, checkpoint),
    );
    const [drafts, ...others] = yield* Effect.all(
      [
        readDrafts(projectId, actor.id, wanted),
        readPages(projectId, unseen, wanted),
        readShared(projectId, wanted),
        readReleases(projectId, wanted),
        readEvents(projectId, unseen, wanted),
      ],
      { concurrency: 'unbounded' },
    );
    const found = [...drafts, ...others.flat()].sort(byAge);
    const shown = found.slice(0, pageSize);
    const changes = yield* readDraftChanges(
      shown.flatMap((entry) => ('draft' in entry ? [entry.id] : [])),
      unseen,
    );
    const entries = shown.flatMap((entry): ActivityEntry[] => {
      if (!('draft' in entry)) {
        return [entry];
      }

      const { agentId, ...draft } = entry;
      const all = changes.filter(({ closedId }) => closedId === draft.id);
      const seen = all.filter(({ isSeen }) => isSeen);

      // One that is only about what they can't see says nothing to them.
      return all.length > 0 && seen.length === 0
        ? []
        : [
            {
              ...draft,
              kind: 'draft',
              agent: agentName(agentId),
              changes: seen
                .slice(0, namedChanges)
                .map(({ kind, name, isRemoved }) => ({
                  kind,
                  name,
                  isRemoved,
                })),
              changeCount: seen.length,
            },
          ];
    });

    return { entries, last: shown.at(-1), hasMore: found.length > pageSize };
  });

  /** A part of the activity, from the newest or from where another part ended. */
  const list = Effect.fnUntraced(function* (
    projectId: string,
    before?: ActivityCursor,
  ) {
    const { entries, last, hasMore } = yield* read(
      projectId,
      before && { after: before },
    );

    return {
      entries,
      /** Where to go on, unless this was everything. */
      next: last && hasMore ? { at: last.at.getTime(), key: last.key } : null,
    };
  });

  /** One entry, for those who have it in their activity. */
  const find = Effect.fnUntraced(function* (projectId: string, key: string) {
    const {
      entries: [entry],
    } = yield* read(projectId, { only: key });

    return entry ?? (yield* Effect.fail(new AccessDeniedError(undefined)));
  });

  return { list, find };
});

function agentName(agentId: string) {
  return findApprovedAgent(agentId)?.name ?? agentId;
}

export class Activity extends Context.Service<Activity>()(
  '@texivora/backend/Activity',
  { make: makeActivity },
) {
  static layer = Layer.effect(Activity, Activity.make);
}
