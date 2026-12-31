import { createHash } from 'node:crypto';
import { partTargets, projectReleases } from '@texivora/database/schema';
import {
  expandCopies,
  hasBrokenData,
  PageDataBrokenError,
  type PageDocument,
  PlatformError,
  pageAssetIds,
  pageDataVariables,
  pageVariables,
  ReleaseCollectionMissingError,
  type RequestPages,
  releaseKey,
  releaseSourceKey,
  requestPagesFile,
  type Variable,
} from '@texivora/kernel';
import { siteFontPath, siteImagePath } from '@texivora/page-renderer';
import {
  describeQuery,
  type QueryCollection,
  readStoredQuery,
} from '@texivora/queries';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Database } from './database';
import type { Drafted } from './draft-records';
import { Execution } from './execution';
import { convertedItems } from './field-conversions';
import { withDrawings } from './page-elements';
import {
  type DataPage,
  type DrawnPage,
  dataKey,
  fontFaces,
  headImages,
  pagedCollections,
  type ReleaseSource,
  type SiteContent,
  SitePages,
  type SiteVariables,
  shownImages,
  siteFiles,
  visitedPages,
} from './site-pages';
import { SiteStorage } from './site-storage';
import { type AnswerAge, answerAges, SourceAnswers } from './source-answers';
import { Storage } from './storage';
import { Variables } from './variables';

/** How often a release is rendered again while its data keeps changing. */
const maximumRenders = 3;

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

/** A file's MD5, which storage reports for what it holds. */
function md5(body: string) {
  return createHash('md5').update(body).digest('hex');
}

/** The stylesheets a page's markup loads, by their release paths. */
function stylesheets(html: string) {
  return [...html.matchAll(/<link rel="stylesheet" href="\/([^"]+)">/g)].map(
    (match) => match[1]!,
  );
}

const makeSiteData = Effect.gen(function* () {
  const { db, query: run } = yield* Database;
  const sitePages = yield* SitePages;
  const { readData, libraryImages, readSource } = sitePages;
  const variablesService = yield* Variables;
  const storage = yield* SiteStorage;
  const library = yield* Storage;
  const { logger } = yield* Execution;
  const sourceAnswers = yield* SourceAnswers;

  /**
   * Every page as the data shows it, with what plugins give for it. What they
   * have to find out for that can be as old as `age` says.
   */
  function drawPages(
    projectId: string,
    pages: readonly DataPage[],
    siteVariables: SiteVariables,
    content: SiteContent,
    age: AnswerAge,
  ) {
    return sourceAnswers.withAnswers(projectId, age, (give) =>
      sitePages.drawPages(pages, siteVariables, content, pages, give),
    );
  }

  /**
   * The variables a site's pages use, with the fields their queries read.
   * Refuses pages that use a value which is gone, so a broken query, link or
   * condition never reaches a release. `drafted` is what only a draft has,
   * for its own pages.
   */
  const pagesVariables = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly DataPage[],
    drafted?: Drafted,
  ) {
    const used = new Set(
      pages.flatMap((page) => pageDataVariables(page.document)),
    );

    if (used.size === 0 && pagedCollections(pages).length === 0) {
      return {
        backendId: null,
        variables: [],
        collections: [],
      } satisfies SiteVariables;
    }

    const { variables: document } = yield* variablesService.currentVariables(
      projectId,
      drafted,
    );
    const { backendId, collections, saved } =
      yield* variablesService.backendCollections(projectId, drafted);
    const broken = pages.filter((page) => {
      const columns = new Map(
        pageVariables(document, { id: page.dataOf ?? page.id, partId }).flatMap(
          (variable) => {
            const keys = used.has(variable.id)
              ? variableColumns(variable, collections)
              : null;

            return keys ? [[variable.id, keys] as const] : [];
          },
        ),
      );

      const { itemsOf } = page.document;

      return (
        hasBrokenData(page.document, columns) ||
        (itemsOf !== undefined &&
          !collections.some((collection) => collection.id === itemsOf))
      );
    });

    if (broken.length > 0) {
      return yield* Effect.fail(
        new PageDataBrokenError({ pages: broken.map((page) => page.name) }),
      );
    }

    const converted = yield* Effect.forEach(
      (drafted?.collections ?? []).flatMap(({ id, fields }) => {
        const before = saved.find((item) => item.id === id);

        return before ? [{ before, fields: [...fields] }] : [];
      }),
      ({ before, fields }) => run(() => convertedItems(db, before, fields)),
    );

    return {
      backendId,
      draftId: drafted?.draftId,
      converted: converted.flat(),
      variables: document.variables.filter((item) => used.has(item.id)),
      collections,
    } satisfies SiteVariables;
  });

  /** Keeps library images with a release's source, where nobody can fetch them. */
  const keepImages = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    ids: readonly string[],
  ) {
    if (ids.length === 0) {
      return;
    }

    const imageKey = (id: string) =>
      releaseSourceKey(projectId, releaseId, `images/${id}`);
    const [assets, held] = yield* Effect.all([
      libraryImages(projectId, ids),
      storage.list(imageKey('')),
    ]);

    yield* Effect.forEach(
      assets.filter(
        (asset) => !asset.deletedAt && !held.has(imageKey(asset.id)),
      ),
      (asset) =>
        Effect.gen(function* () {
          const bytes = yield* library.bytes(asset.key);

          if (bytes) {
            yield* storage.put(imageKey(asset.id), bytes, asset.contentType);
          }
        }),
      { concurrency: 4 },
    );
  });

  /**
   * Keeps what a release was made from, to render it again later, with the
   * images its own design uses and those a visit may show, `visited`. They
   * outlive the library, and one no page shows for now is not among the files
   * visitors can fetch.
   */
  const keepSource = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    source: ReleaseSource,
    designs: readonly PageDocument[],
    visited: readonly string[],
  ) {
    yield* keepImages(projectId, releaseId, [
      ...new Set([...designs.flatMap(pageAssetIds), ...visited]),
    ]);
    yield* storage.put(
      releaseSourceKey(projectId, releaseId),
      JSON.stringify(source),
      'application/json',
    );
  });

  /**
   * Lists the pages that depend on the visit, under a new name for the data,
   * so the sites Worker stops using what it rendered before.
   */
  const keepVisitedPages = (
    projectId: string,
    releaseId: string,
    pages: RequestPages['pages'],
  ) =>
    pages.length > 0
      ? storage.put(
          releaseSourceKey(projectId, releaseId, requestPagesFile),
          JSON.stringify({
            version: 1,
            data: crypto.randomUUID(),
            pages,
          } satisfies RequestPages),
          'application/json',
        )
      : Effect.succeed(undefined);

  /**
   * The images pages show that the release can serve: those it has copied
   * already, ones its design keeps, and new ones its data names, which are
   * copied now. One deleted from the library before that is left out.
   */
  const releaseImages = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    keys: ReadonlyMap<string, string>,
    ids: readonly string[],
  ) {
    const assets = yield* libraryImages(projectId, ids);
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
    visited: RequestPages['pages'],
  ) {
    const prefix = releaseKey(projectId, releaseId, '');
    const keys = yield* storage.list(prefix);
    const images = yield* releaseImages(
      projectId,
      releaseId,
      keys,
      shownImages(drawn),
    );
    const files = siteFiles(source, drawn, images);
    const pages = files.filter((file) => file.path.endsWith('.html'));
    const rest = files.filter((file) => !file.path.endsWith('.html'));
    const kept = new Set([
      ...files.map((file) => `${prefix}${file.path}`),
      ...images.map(
        (image) =>
          `${prefix}${siteImagePath({ assetId: image.id, contentType: image.contentType })}`,
      ),
      ...headImages(source).map((image) => `${prefix}${siteImagePath(image)}`),
      ...fontFaces(source).map((face) => `${prefix}${siteFontPath(face)}`),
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

          // Most pages of a large site do not change, so they are told
          // apart without reading them.
          if (keys.get(key) === md5(file.body)) {
            return;
          }

          const bytes = keys.has(key) ? yield* storage.bytes(key) : null;
          const previous = bytes && new TextDecoder().decode(bytes);

          for (const path of stylesheets(previous ?? '')) {
            kept.add(`${prefix}${path}`);
          }

          yield* storage.put(key, file.body, file.contentType);
        }),
      { concurrency: 4 },
    );
    // From here on visits use the new data, so what older ones left can go.
    yield* keepVisitedPages(projectId, releaseId, visited);
    // Nothing an item no longer shows stays where visitors could fetch it:
    // pages whose required row is gone, and images no page shows now. An
    // older stylesheet goes one render after the page that used it.
    yield* storage.remove([...keys.keys()].filter((key) => !kept.has(key)));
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
    const siteVariables = {
      backendId: source.backendId,
      variables: source.variables.variables,
      collections: source.collections,
    } satisfies SiteVariables;
    let written = shown;

    for (let count = 0; count < maximumRenders; count += 1) {
      const content = yield* readData(projectId, siteVariables, pages);
      const current = dataKey(content);

      if (current === written) {
        return current;
      }

      const drawn = yield* drawPages(
        projectId,
        pages,
        siteVariables,
        content,
        answerAges.any,
      );

      yield* keepImages(projectId, releaseId, content.images);
      yield* writePages(
        projectId,
        releaseId,
        withDrawings(source, drawn),
        drawn,
        visitedPages(pages, siteVariables),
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
   * Renders the project's live sites again after live items of some of its
   * collections changed. It checks no permission: the change was allowed, and a site
   * follows its data whoever changes it. A failure never fails the change:
   * the result says what happened, and null means no site shows the data.
   */
  const renderAfterChange = (
    projectId: string,
    collectionIds: readonly string[],
  ) =>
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
              sql`EXISTS (SELECT 1 FROM json_each(${projectReleases.collections}) WHERE value IN (SELECT value FROM json_each(${JSON.stringify(collectionIds)})))`,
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
    keepVisitedPages,
    renderRelease,
    requireCollections,
    renderAfterChange,
  };
});

export class SiteData extends Context.Service<SiteData>()(
  '@texivora/backend/SiteData',
  { make: makeSiteData },
) {
  static layer = Layer.effect(SiteData, SiteData.make);
}
