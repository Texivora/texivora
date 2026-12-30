import {
  draftChanges,
  partTargets,
  projectReleases,
  siteRedirects,
} from '@texivora/database/schema';
import {
  loopingRedirect,
  maximumRedirects,
  PageEditError,
  redirectSource,
  type SiteRedirect,
  siteRedirect,
} from '@texivora/kernel';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { withChanges } from './draft-pages';
import {
  changeOf,
  changeUnchanged,
  type Draft,
  DraftStore,
  refuse,
  roomInDraft,
} from './draft-store';
import { parseInput } from './input';
import { appPages } from './saved-pages';

/** Only what differs, so redirects that people change meanwhile stay. */
export const draftedRedirects = z.strictObject({
  redirects: z.array(siteRedirect).max(maximumRedirects),
  /** The old addresses of those that the site loses. */
  removed: z.array(z.string()).max(maximumRedirects).optional(),
});

/** The site of an app. */
function siteOf(partId: string) {
  return and(eq(partTargets.partId, partId), eq(partTargets.platform, 'site'));
}

/** Reads what an agent wrote, and says for which entry something is wrong. */
function readEach<Written, Value>(
  schema: z.ZodType<Value>,
  written: readonly Written[],
  name: (item: Written) => string,
) {
  const results = written.map((item) => ({
    item,
    result: schema.safeParse(item),
  }));
  const problems = results.flatMap(({ item, result }) =>
    result.error ? [`${name(item)}: ${result.error.issues[0]!.message}`] : [],
  );

  return problems.length > 0
    ? Effect.fail(
        new PageEditError({ problem: problems.slice(0, 10).join('\n') }),
      )
    : Effect.succeed(results.map(({ result }) => result.data!));
}

/** A site's redirects as a draft changes them. */
export function joinedRedirects(
  saved: readonly SiteRedirect[],
  {
    redirects,
    removed = [],
  }: {
    redirects: readonly SiteRedirect[];
    removed?: readonly string[] | undefined;
  },
) {
  const all = new Map(saved.map((item) => [item.source, item]));

  for (const source of removed) {
    all.delete(source);
  }

  for (const redirect of redirects) {
    all.set(redirect.source, redirect);
  }

  return [...all.values()];
}

/** Each redirect that a draft adds, changes or takes out. */
export function redirectEdits({
  redirects,
  removed,
  before,
}: {
  redirects: readonly SiteRedirect[];
  removed: readonly string[];
  before: readonly SiteRedirect[];
}) {
  return [
    ...redirects.map(({ source, target }) => ({
      source,
      target,
      before: before.find((item) => item.source === source)?.target,
    })),
    // Someone can have taken it out themselves meanwhile.
    ...before
      .filter(({ source }) => removed.includes(source))
      .map(({ source, target }) => ({
        source,
        target: undefined,
        before: target,
      })),
  ];
}

/** Refuses redirects that send visitors around in circles, or are too many. */
export function requireRedirects(
  redirects: readonly SiteRedirect[],
  slugs: readonly (string | null)[],
) {
  if (redirects.length > maximumRedirects) {
    return refuse(
      `A site has up to ${maximumRedirects} redirects. Use /* to move everything below an address with one.`,
    );
  }

  const loop = loopingRedirect(redirects, slugs);

  return loop
    ? refuse(
        `${loop.source} to ${loop.target}: this would send visitors around in circles.`,
      )
    : Effect.void;
}

/** The redirects a draft gives a new app, or changes for one that is there. */
const makeDraftRedirects = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const { db, query } = database;
  const store = yield* DraftStore;

  const readRedirects = Effect.fnUntraced(function* (draftId: string) {
    const [saved] = yield* store.readDocuments(draftId, ['redirects']);

    if (!saved) {
      return { saved, redirects: [], removed: [] };
    }

    return {
      saved,
      ...(yield* parseInput(draftedRedirects, JSON.parse(saved.document))),
    };
  });

  /** What the site of an app has now. */
  function readSaved(partId: string) {
    return query(() =>
      db
        .select({ source: siteRedirects.source, target: siteRedirects.target })
        .from(siteRedirects)
        .innerJoin(partTargets, eq(partTargets.id, siteRedirects.targetId))
        .where(siteOf(partId))
        .orderBy(asc(siteRedirects.source)),
    );
  }

  /**
   * The page addresses of an app's live site that only changes when someone
   * publishes it, or nothing for any other.
   */
  const readLive = Effect.fnUntraced(function* (partId: string) {
    const [live] = yield* query(() =>
      db
        .select({ pages: projectReleases.pages })
        .from(partTargets)
        .innerJoin(
          projectReleases,
          eq(projectReleases.id, partTargets.liveReleaseId),
        )
        .where(and(siteOf(partId), eq(partTargets.autoPublish, false))),
    );

    return (
      live &&
      (JSON.parse(live.pages) as { slug: string | null }[]).map(
        ({ slug }) => slug,
      )
    );
  });

  /** The addresses of the app's pages as the draft has them. */
  const readSlugs = Effect.fnUntraced(function* (
    projectId: string,
    { id, app, edits, removed }: Draft,
  ) {
    const pages = yield* store.readPages(id);
    const saved = edits
      ? yield* appPages(projectId, app.id).pipe(Effect.provide(reads))
      : [];

    return withChanges(saved, pages, removed).map(({ slug }) => slug);
  });

  /**
   * Adds redirects, in place of those their old addresses have, and takes out
   * the ones from the addresses in `remove`. It gives all that are there then.
   */
  const changeRedirects = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: {
      redirects?: readonly SiteRedirect[] | undefined;
      remove?: readonly string[] | undefined;
    },
  ) {
    yield* store.requireAgent;
    yield* store.scope(projectId);
    const added = yield* readEach(
      siteRedirect,
      input.redirects ?? [],
      ({ source, target }) => `${source} to ${target}`,
    );
    const removed = yield* readEach(
      redirectSource,
      input.remove ?? [],
      (source) => source,
    );

    return yield* store.retried(
      Effect.gen(function* () {
        const draft = yield* store.readDraft(projectId, draftId);
        const { saved, ...change } = yield* readRedirects(draftId);
        const site = draft.edits ? yield* readSaved(draft.app.id) : [];
        const before = joinedRedirects(site, change);

        if (added.length === 0 && removed.length === 0) {
          return before;
        }

        const redirects = joinedRedirects(before, {
          redirects: added,
          removed,
        });
        yield* requireRedirects(redirects, yield* readSlugs(projectId, draft));

        const document = {
          redirects: redirects.filter(
            ({ source, target }) =>
              !site.some(
                (item) => item.source === source && item.target === target,
              ),
          ),
          removed: site.flatMap(({ source }) =>
            redirects.some((item) => item.source === source) ? [] : [source],
          ),
        };
        const isEmpty =
          document.redirects.length === 0 && document.removed.length === 0;

        if (saved && isEmpty) {
          yield* store.writeDraft(
            projectId,
            draftId,
            changeUnchanged(draftId, 'redirects', saved),
            [
              db
                .delete(draftChanges)
                .where(changeOf(draftId, 'redirects', saved.id)),
            ],
          );
        } else if (saved) {
          yield* store.updateChange(
            projectId,
            draftId,
            'redirects',
            saved,
            document,
          );
        } else if (!isEmpty) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'redirects',
              id: crypto.randomUUID(),
              document,
            },
            roomInDraft(draftId, 'redirects', 1),
          );
        }

        return redirects;
      }),
    );
  });

  /** Whether the site still has the redirects that were read. */
  function siteUnchanged(partId: string, saved: readonly SiteRedirect[]) {
    const seen = JSON.stringify(saved);
    const itsRedirects = sql`${siteRedirects} INNER JOIN ${partTargets} ON ${partTargets.id} = ${siteRedirects.targetId} WHERE ${siteOf(partId)}`;

    return sql`(SELECT count(*) FROM ${itsRedirects}) = ${saved.length} AND NOT EXISTS (SELECT 1 FROM json_each(${seen}) seen WHERE NOT EXISTS (SELECT 1 FROM ${itsRedirects} AND ${siteRedirects.source} = seen.value ->> '$.source' AND ${siteRedirects.target} = seen.value ->> '$.target'))`;
  }

  /**
   * What gives a site the draft's redirects, in the batch that accepts it:
   * the statements to run once the app is there, while the draft still is.
   */
  function acceptance(
    draftId: string,
    partId: string,
    change: { id: string } | undefined,
    now: Date,
  ) {
    return change
      ? [
          db
            .delete(siteRedirects)
            .where(
              sql`${siteRedirects.targetId} IN (SELECT ${partTargets.id} FROM ${partTargets} WHERE ${siteOf(partId)}) AND ${siteRedirects.source} IN (SELECT gone.value FROM ${draftChanges}, json_each(${draftChanges.document}, '$.removed') gone WHERE ${changeOf(draftId, 'redirects', change.id)})`,
            ),
          db
            .insert(siteRedirects)
            .select(
              sql`SELECT ${partTargets.id}, redirect.value ->> '$.source', redirect.value ->> '$.target', ${now.getTime()} FROM ${draftChanges}, json_each(${draftChanges.document}, '$.redirects') redirect INNER JOIN ${partTargets} ON ${siteOf(partId)} WHERE ${changeOf(draftId, 'redirects', change.id)}`,
            )
            .onConflictDoUpdate({
              target: [siteRedirects.targetId, siteRedirects.source],
              set: { target: sql`excluded.target` },
            }),
        ]
      : [];
  }

  return {
    acceptance,
    changeRedirects,
    readLive,
    readRedirects,
    readSaved,
    siteUnchanged,
  };
});

export class DraftRedirects extends Context.Service<DraftRedirects>()(
  '@texivora/backend/DraftRedirects',
  { make: makeDraftRedirects },
) {
  static layer = Layer.effect(DraftRedirects, DraftRedirects.make);
}
