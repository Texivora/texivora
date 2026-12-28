import {
  draftChanges,
  partTargets,
  siteRedirects,
} from '@texivora/database/schema';
import {
  AppDraftError,
  loopingRedirect,
  maximumRedirects,
  PageEditError,
  redirectSource,
  type SiteRedirect,
  siteRedirect,
} from '@texivora/kernel';
import { sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Database } from './database';
import { changeOf, DraftStore, roomInDraft } from './draft-store';
import { parseInput } from './input';

const redirectsChange = z.strictObject({
  redirects: z.array(siteRedirect).max(maximumRedirects),
});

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

/** The redirects of an app that is still a draft, for its site to start with. */
const makeDraftRedirects = Effect.gen(function* () {
  const { db } = yield* Database;
  const store = yield* DraftStore;

  const readRedirects = Effect.fnUntraced(function* (draftId: string) {
    const [saved] = yield* store.readDocuments(draftId, ['redirects']);

    if (!saved) {
      return { saved, redirects: [] };
    }

    return {
      saved,
      ...(yield* parseInput(redirectsChange, JSON.parse(saved.document))),
    };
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
        const { edits } = yield* store.readDraft(projectId, draftId);

        if (edits) {
          return yield* Effect.fail(new AppDraftError({ reason: 'redirects' }));
        }

        const { saved, redirects: before } = yield* readRedirects(draftId);

        if (added.length === 0 && removed.length === 0) {
          return before;
        }

        const all = new Map(before.map((item) => [item.source, item]));

        for (const source of removed) {
          all.delete(source);
        }

        for (const redirect of added) {
          all.set(redirect.source, redirect);
        }

        const redirects = [...all.values()];

        if (redirects.length > maximumRedirects) {
          return yield* Effect.fail(
            new PageEditError({
              problem: `A site has up to ${maximumRedirects} redirects. Use /* to move everything below an address with one.`,
            }),
          );
        }

        const pages = yield* store.readPages(draftId);
        const loop = loopingRedirect(
          redirects,
          pages.map(({ slug }) => slug),
        );

        if (loop) {
          return yield* Effect.fail(
            new PageEditError({
              problem: `${loop.source} to ${loop.target}: this would send visitors around in circles.`,
            }),
          );
        }

        if (saved) {
          yield* store.updateChange(projectId, draftId, 'redirects', saved, {
            redirects,
          });
        } else {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'redirects',
              id: crypto.randomUUID(),
              document: { redirects },
            },
            roomInDraft(draftId, 'redirects', 1),
          );
        }

        return redirects;
      }),
    );
  });

  /**
   * What gives a site the draft's redirects, in the batch that accepts it:
   * the statements to run after the app was added, while the draft is there.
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
            .insert(siteRedirects)
            .select(
              sql`SELECT ${partTargets.id}, redirect.value ->> '$.source', redirect.value ->> '$.target', ${now.getTime()} FROM ${draftChanges}, json_each(${draftChanges.document}, '$.redirects') redirect INNER JOIN ${partTargets} ON ${partTargets.partId} = ${partId} AND ${partTargets.platform} = 'site' WHERE ${changeOf(draftId, 'redirects', change.id)}`,
            ),
        ]
      : [];
  }

  return { acceptance, changeRedirects, readRedirects };
});

export class DraftRedirects extends Context.Service<DraftRedirects>()(
  '@texivora/backend/DraftRedirects',
  { make: makeDraftRedirects },
) {
  static layer = Layer.effect(DraftRedirects, DraftRedirects.make);
}
