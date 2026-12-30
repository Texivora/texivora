import { projectPages } from '@texivora/database/schema';
import {
  AccessDeniedError,
  type Component,
  PlatformError,
  type ProjectTheme,
  type Variable,
  withoutHidden,
} from '@texivora/kernel';
import { and, eq, inArray } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { InvalidInputError } from '../errors';
import {
  type ActivityChange,
  ActivityEntries,
  differing,
} from './activity-entries';
import type { EntryVersions, PageVersion, Versions } from './activity-versions';
import { Components } from './components';
import { Database } from './database';
import { Pages } from './pages';
import { Themes } from './themes';
import { Variables } from './variables';

type SaveFailure = InstanceType<typeof PlatformError> | InvalidInputError;

/** Something to recover, as it was in one version of an entry. */
type Wanted<Item> = { id: string; name: string; item: Item };

export type Recovered = {
  id: string;
  name: string;
  /** Why it is as it was, unless it was recovered. */
  problem: string | null;
};

/** The chosen ones that this version of an entry has. */
function chosenOf<Item extends { id: string; name: string }>(
  versions: Versions<Item[]> | undefined,
  version: keyof Versions<unknown>,
  ids: readonly string[],
): Wanted<Item>[] {
  return versions
    ? differing(versions).flatMap(({ id, [version]: item }) =>
        item && ids.includes(id) ? [{ id, name: item.name, item }] : [],
      )
    : [];
}

/** Everything there is now, with these as they were. */
function withThese<Item extends { id: string }>(
  current: readonly Item[],
  wanted: readonly Wanted<Item>[],
) {
  const kept = current.map(
    (item) => wanted.find(({ id }) => id === item.id)?.item ?? item,
  );

  return [
    ...kept,
    ...wanted.flatMap(({ id, item }) =>
      current.some((own) => own.id === id) ? [] : [item],
    ),
  ];
}

function isSame(one: unknown, other: unknown) {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** Why something can't be as it was, for the person who wants that. */
function problemOf(error: SaveFailure) {
  if (!(error instanceof InvalidInputError)) {
    return error.message;
  }

  const issue =
    error.cause instanceof z.ZodError
      ? // The others say what is wrong with the data, which nobody typed.
        error.cause.issues.find(({ code }) => code === 'custom')
      : undefined;

  return issue?.message ?? 'It no longer fits what the project has.';
}

/**
 * Recovers what an entry of the activity changed, as it was before or after
 * it. Everything is saved the way a person saves it, so what they may not
 * change stays, and the version of now is kept as an older one.
 */
const makeActivityRecovery = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const entries = yield* ActivityEntries;
  const themes = yield* Themes;
  const variablesService = yield* Variables;
  const componentsService = yield* Components;
  const pagesService = yield* Pages;

  /** Whether these were saved, or why not. One that fails stops no other. */
  function attempt<Failure, Needs>(
    wanted: readonly Pick<Wanted<unknown>, 'id' | 'name'>[],
    save: Effect.Effect<unknown, Failure, Needs>,
  ) {
    const say = (problem: string | null) =>
      wanted.map(({ id, name }): Recovered => ({ id, name, problem }));

    return save.pipe(
      Effect.as(say(null)),
      Effect.catchIf(
        (error): error is Failure & SaveFailure =>
          error instanceof PlatformError || error instanceof InvalidInputError,
        (error) => Effect.succeed(say(problemOf(error))),
      ),
    );
  }

  /**
   * Saves things that are kept in one document together. When that fails, it
   * finds the ones that are the reason, so that the others are still saved.
   */
  function attemptEach<Item, Failure, Needs>(
    wanted: readonly Wanted<Item>[],
    save: (
      wanted: readonly Wanted<Item>[],
    ) => Effect.Effect<unknown, Failure, Needs>,
  ): Effect.Effect<Recovered[], Exclude<Failure, SaveFailure>, Needs> {
    return Effect.gen(function* () {
      const results = yield* attempt(wanted, save(wanted));

      if (wanted.length < 2 || results.every(({ problem }) => !problem)) {
        return results;
      }

      const middle = Math.ceil(wanted.length / 2);

      return [
        ...(yield* attemptEach(wanted.slice(0, middle), save)),
        ...(yield* attemptEach(wanted.slice(middle), save)),
      ];
    });
  }

  const recoverVariables = Effect.fnUntraced(function* (
    projectId: string,
    wanted: readonly Wanted<Variable>[],
  ) {
    const { revision, variables } =
      yield* variablesService.currentVariables(projectId);
    const next = withThese(variables.variables, wanted);

    if (!isSame(next, variables.variables)) {
      yield* variablesService.saveVariables(projectId, revision, {
        ...variables,
        variables: next,
      });
    }
  });

  const recoverComponents = Effect.fnUntraced(function* (
    projectId: string,
    wanted: readonly Wanted<Component>[],
  ) {
    const { revision, components } =
      yield* componentsService.currentComponents(projectId);
    const next = withThese(components.components, wanted);

    if (!isSame(next, components.components)) {
      yield* componentsService.saveComponents(projectId, revision, {
        ...components,
        components: next,
      });
    }
  });

  /** Whether the theme was another one. */
  const recoverTheme = Effect.fnUntraced(function* (
    projectId: string,
    wanted: ProjectTheme,
  ) {
    const { revision, theme } = yield* themes.getTheme(projectId);

    if (isSame(theme, wanted)) {
      return false;
    }

    yield* themes.saveTheme(projectId, revision, wanted);

    return true;
  });

  const recoverPage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    { id, item }: Wanted<PageVersion>,
    hiddenElements: readonly string[],
  ) {
    const now = yield* pagesService.getPage(projectId, partId, id);
    const document = withoutHidden(item.document, hiddenElements);

    if (now.name !== item.name || !isSame(now.document, document)) {
      yield* pagesService.savePage(projectId, partId, id, now.revision, {
        name: item.name,
        document,
        hiddenVersion: now.hiddenVersion,
      });
    }
  });

  /** Those of these pages that the project has or had, and their apps. */
  const placesOf = Effect.fnUntraced(function* (
    projectId: string,
    wanted: readonly Wanted<PageVersion>[],
  ) {
    const rows = yield* query(() =>
      db
        .select({
          id: projectPages.id,
          partId: projectPages.partId,
          deletedAt: projectPages.deletedAt,
        })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            inArray(
              projectPages.id,
              wanted.map(({ id }) => id),
            ),
          ),
        ),
    );

    return wanted.flatMap((page) => {
      const place = rows.find(({ id }) => id === page.id);

      return place
        ? [
            {
              page,
              partId: place.partId ?? projectId,
              isDeleted: place.deletedAt !== null,
            },
          ]
        : [];
    });
  });

  const recoverPages = Effect.fnUntraced(function* (
    projectId: string,
    wanted: readonly Wanted<PageVersion>[],
    elementsOf: (pageId: string) => readonly string[],
  ) {
    const places = yield* placesOf(projectId, wanted);
    // All of them first, as they can link to each other.
    const undeleted = yield* Effect.forEach(
      places,
      ({ page, partId, isDeleted }) =>
        attempt(
          [page],
          isDeleted
            ? pagesService.restorePage(projectId, partId, page.id)
            : Effect.void,
        ),
    );
    const failed = undeleted.flat().filter(({ problem }) => problem !== null);
    const left = places.filter(
      ({ page }) => !failed.some(({ id }) => id === page.id),
    );
    const saved = yield* Effect.forEach(
      left,
      Effect.fnUntraced(function* ({ page, partId, isDeleted }) {
        const [result] = yield* attempt(
          [page],
          recoverPage(projectId, partId, page, elementsOf(page.id)),
        );

        // Nobody asked for the page as it was when it was deleted.
        if (isDeleted && result!.problem !== null) {
          yield* pagesService.undoRestore(projectId, partId, page.id);
        }

        return result!;
      }),
    );
    const isBack = new Set(
      saved.flatMap(({ id, problem }) => (problem === null ? [id] : [])),
    );

    return {
      results: [...failed, ...saved],
      appIds: [
        ...new Set(
          left.flatMap(({ page, partId }) =>
            isBack.has(page.id) ? [partId] : [],
          ),
        ),
      ],
    };
  });

  /**
   * Recovers these of what an entry changed. Something that it did not have
   * in that version is left as it is, so this never deletes anything.
   */
  const recover = Effect.fnUntraced(function* (
    projectId: string,
    {
      key,
      from,
      version,
      ids,
    }: {
      key: string;
      from?: number | undefined;
      version: keyof Versions<unknown>;
      ids: readonly string[];
    },
  ) {
    const {
      versions,
      seeing: { hidden },
      recoverable,
    } = yield* entries.read(projectId, key, from);
    const may = (kind: ActivityChange['kind']) => recoverable.includes(kind);
    const theme =
      ids.includes('theme') && may('theme') && versions.theme?.[version];
    const variables = may('variable')
      ? chosenOf(versions.variables, version, ids)
      : [];
    const components = may('component')
      ? chosenOf(versions.components, version, ids)
      : [];
    const pages = may('page')
      ? [...versions.pages].flatMap(([id, { [version]: item }]) =>
          item && ids.includes(id) && !hidden.pages.includes(id)
            ? [{ id, name: item.name, item }]
            : [],
        )
      : [];

    if (
      (theme ? 1 : 0) + variables.length + components.length + pages.length !==
      new Set(ids).size
    ) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    let isThemed = false;
    // In the order in which they use each other.
    const shared = [
      ...(theme
        ? yield* attempt(
            [{ id: 'theme', name: 'Theme' }],
            recoverTheme(projectId, theme).pipe(
              Effect.tap((changed) =>
                Effect.sync(() => {
                  isThemed = changed;
                }),
              ),
            ),
          )
        : []),
      ...(variables.length > 0
        ? yield* attemptEach(variables, (some) =>
            recoverVariables(projectId, some),
          )
        : []),
      ...(components.length > 0
        ? yield* attemptEach(components, (some) =>
            recoverComponents(projectId, some),
          )
        : []),
    ];
    const { results, appIds } =
      pages.length > 0
        ? yield* recoverPages(projectId, pages, hidden.elementsOf)
        : { results: [], appIds: [] };

    return { results: [...shared, ...results], appIds, isThemed };
  });

  return { recover };
});

export class ActivityRecovery extends Context.Service<ActivityRecovery>()(
  '@texivora/backend/ActivityRecovery',
  { make: makeActivityRecovery },
) {
  static layer = Layer.effect(ActivityRecovery, ActivityRecovery.make);
}
