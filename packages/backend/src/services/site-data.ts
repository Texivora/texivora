import {
  partTargets,
  projectAssets,
  projectReleases,
} from '@texivora/database/schema';
import {
  baseSizeClass,
  collectionFields,
  componentsDocument,
  dataPage,
  expandCopies,
  hasBrokenData,
  type PageData,
  PageDataBrokenError,
  PageDataLimitError,
  type PageDocument,
  PlatformError,
  PublishedDataError,
  pageAssetIds,
  pageDataVariables,
  pageDocument,
  pageVariables,
  projectTheme,
  ReleaseCollectionMissingError,
  type ResolvedStates,
  releaseKey,
  releaseSourceKey,
  requiredVariable,
  type Variable,
  variablesDocument,
} from '@texivora/kernel';
import { renderSite, siteImagePath } from '@texivora/page-renderer';
import {
  describeQuery,
  type QueryCollection,
  queryCollections,
  readStoredQuery,
} from '@texivora/queries';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { StorageError } from '../errors';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { Queries } from './queries';
import { SiteStorage } from './site-storage';
import { Storage } from './storage';
import { Variables } from './variables';

/** How often a release is rendered again while its data keeps changing. */
const maximumRenders = 3;

/**
 * What a release that shows live data was made from, so it can be rendered
 * again with the same pages, queries, fields and theme when only its data
 * has changed. Pages hold their copies unexpanded, as they are saved.
 */
const releaseSource = z
  .object({
    version: z.literal(1),
    name: z.string(),
    description: z.string(),
    /** The Backend part whose collections its queries read. */
    backendId: z.string(),
    pages: z.array(
      z
        .object({
          id: z.string(),
          name: z.string(),
          slug: z.string(),
          title: z.string().nullable(),
          description: z.string().nullable(),
          document: pageDocument,
        })
        .strict(),
    ),
    components: componentsDocument,
    theme: projectTheme,
    variables: variablesDocument,
    collections: z.array(
      z
        .object({
          id: z.uuid(),
          name: z.string(),
          slug: z.string(),
          fields: collectionFields,
        })
        .strict(),
    ),
  })
  .strict();

export type ReleaseSource = Omit<
  z.infer<typeof releaseSource>,
  'collections'
> & { collections: QueryCollection[] };

/** A page about to be drawn, with its copies expanded. */
type DataPage = { id: string; name: string; document: PageDocument };

/** A page as its data shows it. Static pages have no states. */
export type DrawnPage = {
  document: PageDocument;
  states: ResolvedStates | undefined;
  /** It shows a required row that does not exist, so it is not served. */
  missing: boolean;
};

type LibraryImage = { id: string; contentType: string };

/** The variables and fields a site's pages show data with. */
type SiteVariables = {
  backendId: string | null;
  variables: Variable[];
  collections: QueryCollection[];
};

/** Whether a page's elements depend on data or on the time it is rendered. */
function changesWithData(document: PageDocument) {
  return (
    pageDataVariables(document).length > 0 ||
    document.nodes.some((node) =>
      node.states?.some((state) => state.kind === 'custom'),
    )
  );
}

/**
 * A variable's query when its inputs are known before anyone visits the
 * page. One that reads the page's address is not: it has only samples yet,
 * which are for designing and never published.
 */
function knownQuery({ source }: Variable) {
  return source.type === 'query' &&
    Object.values(source.inputs).every((input) => input.type === 'value')
    ? source
    : undefined;
}

/** The collections whose live items these variables show, by ID. */
export function liveCollections(
  variables: readonly Variable[],
  collections: readonly QueryCollection[],
) {
  return [
    ...new Set(
      variables.flatMap((variable) => {
        const query = readStoredQuery(
          knownQuery(variable)?.query ?? null,
          collections,
        ).query;

        return query ? queryCollections(query) : [];
      }),
    ),
  ];
}

/**
 * What each variable is defined as, as a hash by its ID. A release records
 * them, so Studio can tell when a variable it shows was changed since.
 */
export function variableHashes(variables: readonly Variable[]) {
  return Effect.promise(async () => {
    const entries = await Promise.all(
      variables.map(async ({ id, source, required }) => {
        const definition = new TextEncoder().encode(
          JSON.stringify([source, required ?? 'automatic']),
        );
        const hash = new Uint8Array(
          await crypto.subtle.digest('SHA-256', definition),
        );

        return [
          id,
          [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join(''),
        ] as const;
      }),
    );

    return Object.fromEntries(entries);
  });
}

/** The images visitors can see, each once. A missing page shows none. */
export function shownImages(pages: readonly DrawnPage[]) {
  return [
    ...new Set(
      pages.flatMap((page) =>
        page.missing ? [] : pageAssetIds(page.document),
      ),
    ),
  ];
}

/** The columns a variable's links can read, or undefined if it is broken. */
function variableColumns(
  variable: Variable,
  collections: readonly QueryCollection[],
) {
  if (variable.source.type !== 'query') {
    return new Set(['value']);
  }

  const { query } = readStoredQuery(variable.source.query, collections);

  return (
    query &&
    new Set(describeQuery(query, collections).columns.map((item) => item.key))
  );
}

/** A release's files, from its pages as their data shows them. */
export function siteFiles(
  site: Pick<ReleaseSource, 'name' | 'description' | 'pages' | 'theme'>,
  drawn: readonly DrawnPage[],
  images: readonly LibraryImage[],
) {
  return renderSite({
    name: site.name,
    description: site.description,
    pages: site.pages.map((page, index) => ({
      ...page,
      document: drawn[index]!.document,
      states: drawn[index]!.states,
      missing: drawn[index]!.missing,
    })),
    theme: site.theme,
    // Sites publish web apps, which are designed desktop-first.
    base: baseSizeClass('web'),
    images: images.map((image) => ({
      assetId: image.id,
      contentType: image.contentType,
    })),
  });
}

/** The stylesheets a page's markup loads, by their release paths. */
function stylesheets(html: string) {
  return [...html.matchAll(/<link rel="stylesheet" href="\/([^"]+)">/g)].map(
    (match) => match[1]!,
  );
}

const makeSiteData = Effect.gen(function* () {
  const { db, query: run } = yield* Database;
  const queries = yield* Queries;
  const variablesService = yield* Variables;
  const storage = yield* SiteStorage;
  const library = yield* Storage;
  const { logger } = yield* Execution;

  /**
   * The variables a site's pages use, with the fields their queries read.
   * Refuses pages that use a value which is gone, so a broken query, link or
   * condition never reaches a release.
   */
  const pagesVariables = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly DataPage[],
  ) {
    const used = new Set(
      pages.flatMap((page) => pageDataVariables(page.document)),
    );

    if (used.size === 0) {
      return {
        backendId: null,
        variables: [],
        collections: [],
      } satisfies SiteVariables;
    }

    const { variables: document } =
      yield* variablesService.currentVariables(projectId);
    const { backendId, collections } =
      yield* variablesService.backendCollections(projectId);
    const broken = pages.filter((page) => {
      const columns = new Map(
        pageVariables(document, { id: page.id, partId }).flatMap((variable) => {
          const keys = used.has(variable.id)
            ? variableColumns(variable, collections)
            : null;

          return keys ? [[variable.id, keys] as const] : [];
        }),
      );

      return hasBrokenData(page.document, columns);
    });

    if (broken.length > 0) {
      return yield* Effect.fail(
        new PageDataBrokenError({ pages: broken.map((page) => page.name) }),
      );
    }

    return {
      backendId,
      variables: document.variables.filter((item) => used.has(item.id)),
      collections,
    } satisfies SiteVariables;
  });

  /**
   * What the variables hold on a published site now. One whose inputs come
   * from the page's address has nothing yet and is left out.
   */
  const readData = Effect.fnUntraced(function* (
    projectId: string,
    { backendId, variables, collections }: SiteVariables,
  ) {
    const data = new Map<string, PageData>();

    for (const variable of variables) {
      const { source } = variable;
      const known = knownQuery(variable);

      if (source.type === 'value') {
        data.set(variable.id, {
          status: 'ready',
          shape: 'one',
          columns: [
            {
              key: 'value',
              type:
                typeof source.value === 'string' ? 'text' : typeof source.value,
            },
          ],
          rows: [[source.value]],
        });
      }

      if (!known || !backendId) {
        continue;
      }

      const { query, problem } = readStoredQuery(known.query, collections);
      const result = query
        ? yield* queries.publishedRows(
            projectId,
            backendId,
            query,
            collections,
            Object.fromEntries(
              Object.entries(known.inputs).flatMap(([name, input]) =>
                input.type === 'value' ? [[name, String(input.value)]] : [],
              ),
            ),
          )
        : { status: 'failed' as const, message: problem.message };

      if (result.status === 'failed') {
        return yield* Effect.fail(
          new PublishedDataError({
            variable: variable.name,
            problem: result.message,
          }),
        );
      }

      data.set(variable.id, {
        ...result,
        required: requiredVariable(variable, result.shape),
      });
    }

    return data;
  });

  /** Every page as the data shows it. */
  const drawPages = Effect.fnUntraced(function* (
    pages: readonly DataPage[],
    data: ReadonlyMap<string, PageData>,
  ) {
    const drawn = pages.map(({ document }) =>
      changesWithData(document)
        ? dataPage(document, data)
        : { document, states: undefined, missing: false, tooLarge: false },
    );
    const large = pages.filter((_, index) => drawn[index]!.tooLarge);

    if (large.length > 0) {
      return yield* Effect.fail(
        new PageDataLimitError({ pages: large.map((page) => page.name) }),
      );
    }

    return drawn satisfies DrawnPage[];
  });

  const libraryImages = (projectId: string, ids: readonly string[]) =>
    run(() =>
      db
        .select({
          id: projectAssets.id,
          key: projectAssets.key,
          contentType: projectAssets.contentType,
          deletedAt: projectAssets.deletedAt,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            sql`${projectAssets.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
          ),
        ),
    );

  /**
   * Keeps what a release was made from, to render it again later, with the
   * images its own design uses. Those outlive the library, and one the data
   * hides for now is not among the files visitors can fetch.
   */
  const keepSource = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    source: ReleaseSource,
    designs: readonly PageDocument[],
  ) {
    const assets = yield* libraryImages(projectId, [
      ...new Set(designs.flatMap(pageAssetIds)),
    ]);

    yield* Effect.forEach(
      assets.filter((asset) => !asset.deletedAt),
      (asset) =>
        Effect.gen(function* () {
          const bytes = yield* library.bytes(asset.key);

          if (bytes) {
            yield* storage.put(
              releaseSourceKey(projectId, releaseId, `images/${asset.id}`),
              bytes,
              asset.contentType,
            );
          }
        }),
      { concurrency: 4 },
    );
    yield* storage.put(
      releaseSourceKey(projectId, releaseId),
      JSON.stringify(source),
      'application/json',
    );
  });

  /**
   * The images pages show that the release can serve: those it has copied
   * already, ones its design keeps, and new ones its data names, which are
   * copied now. One deleted from the library before that is left out.
   */
  const releaseImages = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    keys: ReadonlySet<string>,
    pages: readonly DrawnPage[],
  ) {
    const assets = yield* libraryImages(projectId, shownImages(pages));
    const served = yield* Effect.forEach(
      assets,
      (asset) =>
        Effect.gen(function* () {
          const key = releaseKey(
            projectId,
            releaseId,
            siteImagePath({
              assetId: asset.id,
              contentType: asset.contentType,
            }),
          );

          if (keys.has(key)) {
            return [asset];
          }

          const kept = yield* storage.bytes(
            releaseSourceKey(projectId, releaseId, `images/${asset.id}`),
          );
          const bytes =
            kept ?? (asset.deletedAt ? null : yield* library.bytes(asset.key));

          if (!bytes) {
            return [];
          }

          yield* storage.put(key, bytes, asset.contentType);

          return [asset];
        }),
      { concurrency: 4 },
    );

    return served.flat();
  });

  /**
   * Replaces a release's pages with newly rendered ones. A page's stylesheet
   * is named by its contents and written first, and the one it replaces is
   * kept until the next time, so no visitor gets one without the other.
   */
  const writePages = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    source: ReleaseSource,
    drawn: readonly DrawnPage[],
  ) {
    const prefix = releaseKey(projectId, releaseId, '');
    const keys = new Set(yield* storage.list(prefix));
    const images = yield* releaseImages(projectId, releaseId, keys, drawn);
    const files = siteFiles(source, drawn, images);
    const pages = files.filter((file) => file.path.endsWith('.html'));
    const rest = files.filter((file) => !file.path.endsWith('.html'));
    const kept = new Set([
      ...files.map((file) => `${prefix}${file.path}`),
      ...images.map(
        (image) =>
          `${prefix}${siteImagePath({ assetId: image.id, contentType: image.contentType })}`,
      ),
    ]);

    yield* Effect.forEach(
      rest.filter((file) => !keys.has(`${prefix}${file.path}`)),
      (file) =>
        storage.put(`${prefix}${file.path}`, file.body, file.contentType),
      { concurrency: 4 },
    );
    yield* Effect.forEach(
      pages,
      (file) =>
        Effect.gen(function* () {
          const key = `${prefix}${file.path}`;
          const bytes = keys.has(key) ? yield* storage.bytes(key) : null;
          const previous = bytes && new TextDecoder().decode(bytes);

          if (previous === file.body) {
            return;
          }

          for (const path of stylesheets(previous ?? '')) {
            kept.add(`${prefix}${path}`);
          }

          yield* storage.put(key, file.body, file.contentType);
        }),
      { concurrency: 4 },
    );
    // Nothing an item no longer shows stays where visitors could fetch it:
    // pages whose required row is gone, and images no page shows now. An
    // older stylesheet goes one render after the page that used it.
    yield* storage.remove([...keys].filter((key) => !kept.has(key)));
  });

  const readSource = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
  ) {
    const bytes = yield* storage.bytes(releaseSourceKey(projectId, releaseId));

    if (!bytes) {
      return yield* Effect.fail(new StorageError(undefined));
    }

    return yield* parseInput(
      releaseSource,
      JSON.parse(new TextDecoder().decode(bytes)),
    );
  });

  /**
   * Renders a release again with the live data of now. It reads the data
   * once more after writing, so of two renders at once, the one that ends
   * last leaves the newest data. `shown` is the data its pages show already.
   * Returns the data they show in the end.
   */
  const renderRelease = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    shown?: string,
  ) {
    const source = yield* readSource(projectId, releaseId);
    const pages = source.pages.map((page) => ({
      ...page,
      document: expandCopies(page.document, source.components.components),
    }));
    let written = shown;

    for (let count = 0; count < maximumRenders; count += 1) {
      const data = yield* readData(projectId, {
        backendId: source.backendId,
        variables: source.variables.variables,
        collections: source.collections,
      });
      const current = dataKey(data);

      if (current === written) {
        return current;
      }

      yield* writePages(
        projectId,
        releaseId,
        source,
        yield* drawPages(pages, data),
      );
      written = current;
    }

    return written;
  });

  /** Refuses a release whose collections are not all there any more. */
  const requireCollections = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    collections: string,
  ) {
    const missing = yield* run(() =>
      db.all<{ id: string }>(
        sql`SELECT read.value AS id FROM json_each(${collections}) AS read WHERE NOT EXISTS (SELECT 1 FROM project_collections WHERE id = read.value AND application_id = ${projectId} AND deleted_at IS NULL)`,
      ),
    );

    if (missing.length === 0) {
      return;
    }

    const { collections: pinned } = yield* readSource(projectId, releaseId);

    return yield* Effect.fail(
      new ReleaseCollectionMissingError({
        collections: missing.map(
          ({ id }) => pinned.find((item) => item.id === id)?.name ?? id,
        ),
      }),
    );
  });

  function updateFailed(error: unknown) {
    logger.diagnostic('site.data_update_failed');

    return Effect.succeed({
      updated: false as const,
      message:
        error instanceof PlatformError
          ? error.message
          : 'The site could not be updated.',
    });
  }

  /**
   * Renders the project's live sites again after a collection's live items
   * changed. It checks no permission: the change was allowed, and a site
   * follows its data whoever changes it. A failure never fails the change:
   * the result says what happened, and null means no site shows the data.
   */
  const renderAfterChange = (projectId: string, collectionId: string) =>
    Effect.gen(function* () {
      const releases = yield* run(() =>
        db
          .select({ id: projectReleases.id })
          .from(projectReleases)
          .innerJoin(
            partTargets,
            eq(partTargets.liveReleaseId, projectReleases.id),
          )
          .where(
            and(
              eq(projectReleases.applicationId, projectId),
              isNotNull(projectReleases.collections),
              sql`EXISTS (SELECT 1 FROM json_each(${projectReleases.collections}) WHERE value = ${collectionId})`,
            ),
          ),
      );

      if (releases.length === 0) {
        return null;
      }

      // One site that cannot follow never holds back the others.
      const outcomes = yield* Effect.forEach(releases, (release) =>
        renderRelease(projectId, release.id).pipe(
          Effect.as({ updated: true as const }),
          Effect.catch((error) => updateFailed(error)),
        ),
      );

      return (
        outcomes.find((outcome) => !outcome.updated) ?? {
          updated: true as const,
        }
      );
    }).pipe(Effect.catch((error) => updateFailed(error)));

  return {
    pagesVariables,
    readData,
    drawPages,
    keepSource,
    renderRelease,
    requireCollections,
    renderAfterChange,
  };
});

/** Data as text, to tell whether pages show what it is now. */
export function dataKey(data: ReadonlyMap<string, PageData>) {
  return JSON.stringify([...data]);
}

export class SiteData extends Context.Service<SiteData>()(
  '@texivora/backend/SiteData',
  { make: makeSiteData },
) {
  static layer = Layer.effect(SiteData, SiteData.make);
}
