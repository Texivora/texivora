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

/** Something to bring back, as it was in one version of an entry. */
type Wanted<Item> = { id: string; name: string; item: Item };

export type Returned = {
  id: string;
  name: string;
  /** Why it is as it was, unless it was brought back. */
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

/**
 * Brings back what an entry of the activity changed, as it was before or after
 * it. Everything is saved the way a person saves it, so what they may not
 * change stays, and the version of now is kept as an older one.
 */
const makeActivityReturns = Effect.gen(function* () {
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
      wanted.map(({ id, name }): Returned => ({ id, name, problem }));

    return save.pipe(
      Effect.as(say(null)),
      Effect.catchIf(
        (error): error is Failure & InstanceType<typeof PlatformError> =>
          error instanceof PlatformError,
        (error) => Effect.succeed(say(error.message)),
      ),
    );
  }

  const returnVariables = Effect.fnUntraced(function* (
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

  const returnComponents = Effect.fnUntraced(function* (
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

  const returnTheme = Effect.fnUntraced(function* (
    projectId: string,
    wanted: ProjectTheme,
  ) {
    const { revision, theme } = yield* themes.getTheme(projectId);

    if (!isSame(theme, wanted)) {
      yield* themes.saveTheme(projectId, revision, wanted);
    }
  });

  const returnPage = Effect.fnUntraced(function* (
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

  const returnPages = Effect.fnUntraced(function* (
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
    const saved = yield* Effect.forEach(left, ({ page, partId }) =>
      attempt([page], returnPage(projectId, partId, page, elementsOf(page.id))),
    );

    return {
      returned: [...failed, ...saved.flat()],
      appIds: [...new Set(left.map(({ partId }) => partId))],
    };
  });

  /**
   * Brings back these of what an entry changed. Something that it did not have
   * in that version is left as it is, so this never deletes anything.
   */
  const bringBack = Effect.fnUntraced(function* (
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
      restorable,
    } = yield* entries.read(projectId, key, from);
    const may = (kind: ActivityChange['kind']) => restorable.includes(kind);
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

    // In the order in which they use each other.
    const shared = [
      ...(theme
        ? yield* attempt(
            [{ id: 'theme', name: 'Theme' }],
            returnTheme(projectId, theme),
          )
        : []),
      ...(variables.length > 0
        ? yield* attempt(variables, returnVariables(projectId, variables))
        : []),
      ...(components.length > 0
        ? yield* attempt(components, returnComponents(projectId, components))
        : []),
    ];
    const { returned, appIds } =
      pages.length > 0
        ? yield* returnPages(projectId, pages, hidden.elementsOf)
        : { returned: [], appIds: [] };

    return { returned: [...shared, ...returned], appIds };
  });

  return { bringBack };
});

export class ActivityReturns extends Context.Service<ActivityReturns>()(
  '@texivora/backend/ActivityReturns',
  { make: makeActivityReturns },
) {
  static layer = Layer.effect(ActivityReturns, ActivityReturns.make);
}
