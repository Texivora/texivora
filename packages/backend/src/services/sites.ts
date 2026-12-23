import {
  auditEvents,
  pageRevisions,
  partTargets,
  projectAssets,
  projectPages,
  projectParts,
  projectReleases,
  user,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AutosavesPendingError,
  expandCopies,
  homePageId,
  IconMissingError,
  ImageMissingError,
  InvalidPageLinkError,
  iconKey,
  itemPageAddress,
  missingTokens,
  nodeActions,
  type PageDocument,
  PlatformError,
  PublishConflictError,
  pageAssetIds,
  pageDocument,
  pageDocumentVersion,
  pageIcons,
  pageRoleOf,
  releaseKey,
  SiteSlugTakenError,
  siteSlug,
  slugFromName,
  ThemeConflictError,
  ThemeTokenMissingError,
  variablesDocumentVersion,
} from '@texivora/kernel';
import {
  iconLicensesPath,
  rendererVersion,
  siteImagePath,
} from '@texivora/page-renderer';
import { and, asc, desc, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { strToU8, zipSync } from 'fflate';
import { StorageError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { autosavesPending } from './autosaves';
import { Components } from './components';
import { Database } from './database';
import { Execution } from './execution';
import { Icons } from './icons';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';
import { SiteData, variableHashes } from './site-data';
import {
  dataKey,
  liveCollections,
  type ReleaseSource,
  releaseUsesField,
  SitePages,
  shownImages,
  siteFiles,
  visitedPages,
} from './site-pages';
import { SiteStorage } from './site-storage';
import { Storage } from './storage';
import { Themes } from './themes';
import { Variables } from './variables';

// Gives each page without a pinned slug a unique one derived from its name.
function assignSlugs<
  Page extends {
    id: string;
    name: string;
    slug: string | null;
    /** For a page made for each item, what its address is made from. */
    itemsName: string | undefined;
  },
>(pages: Page[], homeId: string) {
  const used = new Set(pages.flatMap((page) => (page.slug ? [page.slug] : [])));

  return pages.map((page) => {
    // Home is served at `/`. A page that takes over as Home after the first
    // one was deleted gives up the path it had, in the same release.
    if (page.id === homeId) {
      return { ...page, assigned: '', isNew: false, unpin: !!page.slug };
    }

    if (page.slug) {
      return { ...page, assigned: page.slug, isNew: false, unpin: false };
    }

    const base = slugFromName(page.itemsName ?? page.name);

    function address(slug: string) {
      return page.itemsName === undefined ? slug : itemPageAddress(slug);
    }

    let candidate = address(base);

    for (let suffix = 2; used.has(candidate); suffix += 1) {
      candidate = address(`${base.slice(0, 60).replace(/-+$/, '')}-${suffix}`);
    }

    used.add(candidate);

    return { ...page, assigned: candidate, isNew: true, unpin: false };
  });
}

/** How many releases are read to tell which use a field. */
const maximumCheckedReleases = 100;

const makeSites = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const storage = yield* SiteStorage;
  const images = yield* Storage;
  const themes = yield* Themes;
  const iconsService = yield* Icons;
  const componentsService = yield* Components;
  const siteData = yield* SiteData;
  const sitePages = yield* SitePages;
  const variablesService = yield* Variables;
  const { db } = database;
  const { logger } = execution;

  // A Web app publishes through its site target. Archived apps publish
  // nothing.
  const scope = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'design',
    );
    const [target] = yield* database.query(() =>
      db
        .select({
          id: partTargets.id,
          partId: partTargets.partId,
          siteSlug: partTargets.siteSlug,
          liveReleaseId: partTargets.liveReleaseId,
          autoPublish: partTargets.autoPublish,
        })
        .from(partTargets)
        .innerJoin(
          projectParts,
          and(
            eq(projectParts.id, partTargets.partId),
            eq(projectParts.applicationId, partTargets.applicationId),
          ),
        )
        .where(
          and(
            eq(partTargets.applicationId, projectId),
            eq(partTargets.partId, partId),
            eq(partTargets.platform, 'site'),
            eq(projectParts.kind, 'web'),
            isNull(projectParts.archivedAt),
          ),
        )
        .orderBy(asc(projectParts.createdAt), asc(projectParts.id))
        .limit(1),
    );

    if (!target) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      project,
      actor,
      target,
      authorized: sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM part_targets t JOIN project_parts p ON p.id = t.part_id AND p.application_id = t.application_id WHERE t.id = ${target.id} AND t.application_id = ${projectId} AND t.platform = 'site' AND p.archived_at IS NULL)`,
    };
  });

  const slugTaken = (slug: string, targetId: string) =>
    database
      .query(() =>
        db
          .select({ id: partTargets.id })
          .from(partTargets)
          .where(
            and(eq(partTargets.siteSlug, slug), ne(partTargets.id, targetId)),
          ),
      )
      .pipe(Effect.map((rows) => rows.length > 0));

  /**
   * Checks a release that just went live against its data, which shows as
   * `shown`. It is live either way, so a failure is only logged.
   */
  const followData = (
    projectId: string,
    releaseId: string,
    shown: string | undefined,
  ) =>
    siteData.renderRelease(projectId, releaseId, shown).pipe(
      Effect.catch(() => {
        logger.diagnostic('site.data_update_failed');

        return Effect.succeed(undefined);
      }),
    );

  const publishOnce = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: { siteSlug?: unknown; autoPublish?: boolean | undefined },
    options: { automatic?: boolean } = {},
  ) {
    const { project, actor, target, authorized } = yield* scope(
      projectId,
      partId,
    );
    // A site keeps the address it already has, even one a later rule
    // refuses, such as a slug ending in -v<n> from before version addresses.
    const slug =
      target.siteSlug &&
      (input.siteSlug === undefined || input.siteSlug === target.siteSlug)
        ? target.siteSlug
        : yield* parseInput(siteSlug, input.siteSlug);

    // A new address breaks the links to the old one, so only the owner moves
    // a site; designers publish it at the address it has.
    if (target.siteSlug && slug !== target.siteSlug) {
      yield* applicationsService.requireApplication(projectId, 'manage');
    }

    if (yield* slugTaken(slug, target.id)) {
      return yield* Effect.fail(new SiteSlugTakenError(undefined));
    }

    const pending = autosavesPending(projectId, target.partId, target.id);
    // Only a person publishes autosaved edits, which may be half done.
    const refuseAutosaves = Effect.gen(function* () {
      if (!options.automatic) {
        return;
      }

      const [state] = yield* database.query(() =>
        db
          .select({ pending })
          .from(partTargets)
          .where(eq(partTargets.id, target.id)),
      );

      if (state?.pending) {
        return yield* Effect.fail(new AutosavesPendingError(undefined));
      }
    });

    yield* refuseAutosaves;

    // Saved revisions only: drafts never reach a release.
    const rows = yield* database.query(() =>
      db
        .select({
          id: projectPages.id,
          name: pageRevisions.name,
          slug: projectPages.slug,
          revision: projectPages.revision,
          document: pageRevisions.document,
          title: pageRevisions.title,
          description: pageRevisions.description,
        })
        .from(projectPages)
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            eq(projectPages.partId, target.partId),
            isNull(projectPages.deletedAt),
          ),
        )
        .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
    );
    const homeId = homePageId(
      rows.filter((row) => !pageRoleOf(row.slug)),
      target.partId,
    );

    if (!homeId) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const parsed = yield* Effect.forEach(rows, (row) =>
      parseInput(pageDocument, JSON.parse(row.document)),
    );
    // Home is served at the site's own address, so it is one page.
    const savedDocuments = parsed.map((document, index): PageDocument => {
      const { itemsOf: _, ...single } = document;

      return rows[index]!.id === homeId ? single : document;
    });
    const itemCollections = savedDocuments.some(({ itemsOf }) => itemsOf)
      ? (yield* variablesService.backendCollections(projectId)).collections
      : [];
    const pages = assignSlugs(
      rows.map((row, index) => {
        const { itemsOf } = savedDocuments[index]!;

        return {
          ...row,
          itemsName:
            itemsOf &&
            (itemCollections.find(({ id }) => id === itemsOf)?.slug ??
              row.name),
        };
      }),
      homeId,
    );
    // Copies publish as their components' main designs, as saved now.
    const saved = yield* componentsService.currentComponents(projectId);
    const documents = savedDocuments.map((document) =>
      expandCopies(document, saved.components.components),
    );
    const ids = new Set(pages.map((page) => page.id));
    const deadLink = documents.some((document) =>
      document.nodes
        .flatMap(nodeActions)
        .some(
          (action) => action.type === 'navigate' && !ids.has(action.pageId),
        ),
    );

    if (deadLink) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    // The saved theme, never a draft. Deleting a used token is refused, so a
    // missing one comes from a page saved while the theme changed.
    const theme = yield* themes.currentTheme(projectId);

    const unresolved = pages.filter(
      (_, index) => missingTokens(documents[index]!, theme.theme).length > 0,
    );

    if (unresolved.length > 0) {
      return yield* Effect.fail(
        new ThemeTokenMissingError({
          pages: unresolved.map((page) => page.name),
        }),
      );
    }

    const { icons, licenses } = yield* iconsService.drawings(
      projectId,
      documents.flatMap(pageIcons),
    );
    const iconless = pages.filter((_, index) =>
      pageIcons(documents[index]!).some((icon) => !icons.has(iconKey(icon))),
    );

    if (iconless.length > 0) {
      return yield* Effect.fail(
        new IconMissingError({ pages: iconless.map((page) => page.name) }),
      );
    }

    // What the pages show from the project's published live items now.
    const dataPages = pages.map((page, index) => ({
      id: page.id,
      name: page.name,
      document: documents[index]!,
    }));
    const siteVariables = yield* siteData.pagesVariables(
      projectId,
      target.partId,
      dataPages,
    );
    const content = yield* siteData.readData(
      projectId,
      siteVariables,
      dataPages,
    );
    const drawn = yield* siteData.drawPages(dataPages, siteVariables, content);

    // The library images the pages show. A page can still show one deleted
    // while it was open, and publishing names it instead of dropping it.
    const library = yield* database.query(() =>
      db
        .select({
          id: projectAssets.id,
          key: projectAssets.key,
          contentType: projectAssets.contentType,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            isNull(projectAssets.deletedAt),
          ),
        ),
    );
    const used = new Set(shownImages(drawn));
    const shown = library.filter((asset) => used.has(asset.id));
    const imageBytes = yield* Effect.forEach(
      shown,
      (asset) => images.bytes(asset.key),
      { concurrency: 4 },
    );
    const published = new Set(
      shown.flatMap((asset, index) => (imageBytes[index] ? [asset.id] : [])),
    );
    // One only an item names is left out instead: the page is not at fault.
    const imageless = pages.filter((page, index) => {
      const own = new Set(pageAssetIds(documents[index]!));

      return shownImages(drawn.filter(({ pageId }) => pageId === page.id)).some(
        (id) => own.has(id) && !published.has(id),
      );
    });

    if (imageless.length > 0) {
      return yield* Effect.fail(
        new ImageMissingError({ pages: imageless.map((page) => page.name) }),
      );
    }

    const site = {
      name: project.name,
      description: project.description,
      pages: pages.map((page, index) => ({
        id: page.id,
        name: page.name,
        slug: page.assigned,
        document: savedDocuments[index]!,
        title: page.title,
        description: page.description,
      })),
      theme: theme.theme,
      ...(icons.size > 0 && {
        icons: Object.fromEntries(icons),
        iconLicenses: licenses,
      }),
    };
    const siteImages = shown.filter((asset) => published.has(asset.id));
    const files = siteFiles(site, drawn, siteImages);
    const collections = liveCollections(
      siteVariables.variables,
      siteVariables.collections,
      dataPages,
    );
    const visited = visitedPages(
      dataPages.map((page, index) => ({
        ...page,
        slug: pages[index]!.assigned,
      })),
      siteVariables,
    );
    const source: ReleaseSource | null =
      collections.length > 0 || visited.length > 0
        ? {
            version: 1,
            ...site,
            backendId: siteVariables.backendId,
            components: saved.components,
            variables: {
              version: variablesDocumentVersion,
              variables: siteVariables.variables,
            },
            collections: siteVariables.collections,
          }
        : null;
    const releaseId = crypto.randomUUID();
    // Each release carries its own copy of every image it shows, so deleting
    // an image from the library never breaks a published site.
    const imageFiles = shown.flatMap((asset, index) => {
      const body = imageBytes[index];

      return body
        ? [
            {
              path: siteImagePath({
                assetId: asset.id,
                contentType: asset.contentType,
              }),
              contentType: asset.contentType,
              body,
            },
          ]
        : [];
    });
    const size =
      files.reduce(
        (total, file) => total + new TextEncoder().encode(file.body).byteLength,
        0,
      ) + imageFiles.reduce((total, file) => total + file.body.byteLength, 0);

    // Unreferenced files from a failed commit are never served.
    yield* Effect.forEach(
      [...files, ...imageFiles],
      (file) =>
        storage.put(
          releaseKey(projectId, releaseId, file.path),
          file.body,
          file.contentType,
        ),
      { concurrency: 4 },
    );

    if (source) {
      yield* siteData.keepSource(
        projectId,
        releaseId,
        source,
        documents,
        content.images,
      );
      yield* siteData.keepVisitedPages(projectId, releaseId, visited);
    }

    const contents = JSON.stringify(
      pages.map((page) => ({
        pageId: page.id,
        revision: page.revision,
        slug: page.assigned,
      })),
    );
    // An autosave while this was uploading may have replaced a revision
    // this was built from.
    const revisionsExist = sql`(NOT EXISTS (SELECT 1 FROM json_each(${contents}) page WHERE NOT EXISTS (SELECT 1 FROM page_revisions WHERE page_id = json_extract(page.value, '$.pageId') AND revision = json_extract(page.value, '$.revision'))) AND (${saved.revision} = 0 OR EXISTS (SELECT 1 FROM component_revisions WHERE application_id = ${projectId} AND revision = ${saved.revision})))`;
    const pinned = pages.filter((page) => page.isNew);
    const unpinned = pages.filter((page) => page.unpin);
    const [, release] = yield* database
      .commit(
        sql`${authorized} AND NOT EXISTS (SELECT 1 FROM part_targets WHERE site_slug = ${slug} AND id <> ${target.id}) AND (${hasProjectPermission(actor.id, projectId, 'manage')} OR EXISTS (SELECT 1 FROM part_targets WHERE id = ${target.id} AND (site_slug IS NULL OR site_slug = ${slug})))${
          // A rollback or unpublish while this was uploading turned auto
          // publish off, and wins.
          options.automatic
            ? sql` AND EXISTS (SELECT 1 FROM part_targets WHERE id = ${target.id} AND auto_publish = 1 AND live_release_id IS NOT NULL) AND NOT ${pending}`
            : sql``
        }${
          // A theme saved while this was uploading would otherwise be
          // replaced by the older one this rendered.
          sql` AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${theme.revision})`
        } AND ${revisionsExist}`,
        [
          db
            .insert(projectReleases)
            .values({
              id: releaseId,
              applicationId: projectId,
              targetId: target.id,
              number: sql`(SELECT COALESCE(MAX(number), 0) + 1 FROM project_releases WHERE target_id = ${target.id})`,
              actorId: actor.id,
              rendererVersion,
              documentVersion: pageDocumentVersion,
              pages: contents,
              themeRevision: theme.revision,
              componentRevision: saved.revision,
              collections: source && JSON.stringify(collections),
              variables:
                siteVariables.variables.length > 0
                  ? JSON.stringify(
                      yield* variableHashes(siteVariables.variables),
                    )
                  : null,
              size,
            })
            .returning(),
          db
            .update(partTargets)
            .set({
              siteSlug: slug,
              liveReleaseId: releaseId,
              ...(input.autoPublish === undefined
                ? {}
                : { autoPublish: input.autoPublish }),
            })
            .where(eq(partTargets.id, target.id)),
          ...unpinned.map((page) =>
            db
              .update(projectPages)
              .set({ slug: null })
              .where(
                and(
                  eq(projectPages.id, page.id),
                  eq(projectPages.partId, target.partId),
                ),
              ),
          ),
          ...pinned.map((page) =>
            db
              .update(projectPages)
              .set({ slug: page.assigned })
              .where(
                and(
                  eq(projectPages.id, page.id),
                  eq(projectPages.partId, target.partId),
                  isNull(projectPages.slug),
                ),
              ),
          ),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'project.published',
            executionId: execution.id,
          }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (error) =>
            Effect.gen(function* () {
              if (yield* slugTaken(slug, target.id)) {
                return yield* Effect.fail(new SiteSlugTakenError(undefined));
              }

              // An autosave landed while this was uploading.
              yield* refuseAutosaves;

              const now = yield* themes.currentTheme(projectId);

              if (now.revision !== theme.revision) {
                return yield* Effect.fail(new ThemeConflictError(undefined));
              }

              const [state] = yield* database.query(() =>
                db
                  .select({ current: revisionsExist.mapWith(Boolean) })
                  .from(partTargets)
                  .where(eq(partTargets.id, target.id)),
              );

              return yield* Effect.fail(
                state?.current ? error : new PublishConflictError(undefined),
              );
            }),
        ),
      );

    // An item that changed while this was uploading updated the release that
    // was live then, so this one checks its data once more.
    if (source) {
      yield* followData(projectId, releaseId, dataKey(content));
    }

    return { siteSlug: slug, release: release[0]! };
  });

  /** Publishes the saved pages, again from the latest if some were saved. */
  const publish = (...input: Parameters<typeof publishOnce>) =>
    publishOnce(...input).pipe(
      Effect.retry({
        times: 2,
        while: (error) => error instanceof PublishConflictError,
      }),
    );

  const unpublish = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const { project, actor, target, authorized } = yield* scope(
      projectId,
      partId,
    );

    yield* database.commit(authorized, [
      db
        .update(partTargets)
        // A site that is not live has nothing to keep up to date.
        .set({ liveReleaseId: null, autoPublish: false })
        .where(eq(partTargets.id, target.id)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation: 'project.unpublished',
        executionId: execution.id,
      }),
    ]);

    return { published: false };
  });

  const setAutoPublish = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    autoPublish: boolean,
  ) {
    const { project, actor, target, authorized } = yield* scope(
      projectId,
      partId,
    );

    yield* database.commit(authorized, [
      db
        .update(partTargets)
        .set({ autoPublish })
        .where(eq(partTargets.id, target.id)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation: autoPublish
          ? 'project.auto_publish_enabled'
          : 'project.auto_publish_disabled',
        executionId: execution.id,
      }),
    ]);

    return { autoPublish };
  });

  /**
   * Publishes the saved pages again when the project publishes automatically
   * and its site is live. A failure never fails the save that triggered it:
   * the result says what happened, and null means nothing was attempted.
   */
  const publishAfterSave = (projectId: string, partId: string) =>
    Effect.gen(function* () {
      // Apps without a site, such as a Mobile app, have nothing to publish.
      const target = yield* scope(projectId, partId).pipe(
        Effect.map((scoped) => scoped.target),
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.succeed(null),
        ),
      );

      if (!target?.autoPublish || !target.liveReleaseId) {
        return null;
      }

      const outcome = yield* publish(
        projectId,
        partId,
        {},
        { automatic: true },
      ).pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (error) =>
            // Auto publish was turned off meanwhile, so there is nothing to
            // report; anything else is a real failure.
            scope(projectId, partId).pipe(
              Effect.flatMap(({ target: current }) =>
                current.autoPublish && current.liveReleaseId
                  ? Effect.fail(error)
                  : Effect.succeed(null),
              ),
            ),
        ),
        // The theme was saved again meanwhile, and that save publishes it.
        Effect.catchIf(
          (error) => error instanceof ThemeConflictError,
          () => Effect.succeed(null),
        ),
      );

      if (!outcome) {
        return null;
      }

      return {
        published: true as const,
        releaseNumber: outcome.release.number,
      };
    }).pipe(
      Effect.catch((error) => {
        logger.diagnostic('site.auto_publish_failed');

        return Effect.succeed({
          published: false as const,
          message:
            error instanceof PlatformError
              ? error.message
              : 'The site could not be published.',
        });
      }),
    );

  /**
   * Publishes every live site of the project that publishes automatically,
   * after a change all of them use, such as a saved theme. Lists what
   * happened for each one that was attempted.
   */
  const publishProjectAfterSave = Effect.fnUntraced(function* (
    projectId: string,
  ) {
    const targets = yield* database.query(() =>
      db
        .select({ partId: partTargets.partId })
        .from(partTargets)
        .where(
          and(
            eq(partTargets.applicationId, projectId),
            eq(partTargets.platform, 'site'),
            eq(partTargets.autoPublish, true),
            isNotNull(partTargets.liveReleaseId),
          ),
        ),
    );
    const outcomes = yield* Effect.forEach(targets, ({ partId }) =>
      publishAfterSave(projectId, partId).pipe(
        Effect.map((outcome) => (outcome ? { partId, ...outcome } : null)),
      ),
    );

    return outcomes.filter((outcome) => outcome !== null);
  });

  const releaseColumns = {
    id: projectReleases.id,
    number: projectReleases.number,
    actorId: projectReleases.actorId,
    actorName: user.name,
    size: projectReleases.size,
    pages: projectReleases.pages,
    themeRevision: projectReleases.themeRevision,
    collections: projectReleases.collections,
    variables: projectReleases.variables,
    createdAt: projectReleases.createdAt,
  };

  // Each release lists the page revisions it contains, so Studio can tell
  // when saved pages differ from the live site.
  function presentRelease({
    pages,
    collections,
    variables: _,
    ...release
  }: {
    pages: string;
    collections: string | null;
    variables: string | null;
    id: string;
    number: number;
    actorId: string;
    actorName: string;
    size: number;
    themeRevision: number | null;
    createdAt: Date;
  }) {
    const contents = JSON.parse(pages) as {
      pageId: string;
      revision: number;
      slug: string;
    }[];

    return {
      ...release,
      pages: contents,
      pageCount: contents.length,
      /** Whether it shows live data, as it is now rather than as published. */
      liveData: collections !== null,
    };
  }

  const variablesChanged = Effect.fnUntraced(function* (
    projectId: string,
    recorded: string | null,
  ) {
    if (!recorded) {
      return false;
    }

    const published = JSON.parse(recorded) as Record<string, string>;
    const { variables } = yield* variablesService.currentVariables(projectId);
    const current = yield* variableHashes(
      variables.variables.filter((item) => Object.hasOwn(published, item.id)),
    );

    return Object.entries(published).some(([id, hash]) => current[id] !== hash);
  });

  /** The newest releases, up to `limit`, with the total and the live one. */
  const listReleases = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    limit = 10,
  ) {
    const { target, authorized } = yield* scope(projectId, partId);
    const [releases, counts, live] = yield* Effect.all([
      database.query(() =>
        db
          .select(releaseColumns)
          .from(projectReleases)
          .innerJoin(user, eq(user.id, projectReleases.actorId))
          .where(and(eq(projectReleases.targetId, target.id), authorized))
          .orderBy(desc(projectReleases.number))
          .limit(limit),
      ),
      database.query(() =>
        db
          .select({ total: sql<number>`count(*)` })
          .from(projectReleases)
          .where(and(eq(projectReleases.targetId, target.id), authorized)),
      ),
      // The live release may be older than the newest few after a rollback.
      target.liveReleaseId
        ? database.query(() =>
            db
              .select(releaseColumns)
              .from(projectReleases)
              .innerJoin(user, eq(user.id, projectReleases.actorId))
              .where(
                and(
                  eq(projectReleases.id, target.liveReleaseId!),
                  eq(projectReleases.targetId, target.id),
                  authorized,
                ),
              ),
          )
        : Effect.succeed([]),
    ]);

    return {
      siteSlug: target.siteSlug,
      liveReleaseId: target.liveReleaseId,
      autoPublish: target.autoPublish,
      total: counts[0]?.total ?? 0,
      /** Whether a variable the live release shows was changed since. */
      variablesChanged: yield* variablesChanged(
        projectId,
        live[0]?.variables ?? null,
      ),
      live: live[0] ? presentRelease(live[0]) : null,
      releases: releases.map(presentRelease),
    };
  });

  /**
   * The releases that use a field, by the app they belong to, so erasing its
   * values can warn about them first. It reads the live releases and the
   * newest others; `unchecked` counts those it could not tell about.
   */
  const releasesUsingField = Effect.fnUntraced(function* (
    projectId: string,
    collectionId: string,
    fieldId: string,
  ) {
    const { id: actorId } = yield* Actor;
    yield* applicationsService.requireApplication(projectId, 'design');
    const releases = yield* database.query(() =>
      db
        .select({
          id: projectReleases.id,
          number: projectReleases.number,
          partId: projectParts.id,
          app: projectParts.name,
          live: sql<number>`${partTargets.liveReleaseId} IS ${projectReleases.id}`,
        })
        .from(projectReleases)
        .innerJoin(partTargets, eq(partTargets.id, projectReleases.targetId))
        .innerJoin(projectParts, eq(projectParts.id, partTargets.partId))
        .where(
          and(
            eq(projectReleases.applicationId, projectId),
            sql`EXISTS (SELECT 1 FROM json_each(${projectReleases.collections}) WHERE value = ${collectionId})`,
            hasProjectPermission(actorId, projectId, 'design'),
          ),
        )
        .orderBy(
          desc(sql`${partTargets.liveReleaseId} IS ${projectReleases.id}`),
          desc(projectReleases.createdAt),
          desc(projectReleases.number),
        ),
    );
    const checked = yield* Effect.forEach(
      releases.slice(0, maximumCheckedReleases),
      (release) =>
        sitePages.readSource(projectId, release.id).pipe(
          Effect.map((source) => ({
            ...release,
            uses: releaseUsesField(source, collectionId, fieldId),
          })),
          Effect.catch(() => Effect.succeed({ ...release, uses: null })),
        ),
      { concurrency: 6 },
    );
    const using = checked.filter(({ uses }) => uses);
    const apps = [...new Set(using.map(({ partId }) => partId))].map(
      (partId) => {
        const own = using.filter((release) => release.partId === partId);

        return {
          partId,
          name: own[0]!.app,
          live: own.find(({ live }) => live)?.number ?? null,
          older: own.flatMap(({ live, number }) => (live ? [] : [number])),
        };
      },
    );

    return {
      apps,
      unchecked:
        releases.length -
        checked.length +
        checked.filter(({ uses }) => uses === null).length,
    };
  });

  const requireRelease = Effect.fnUntraced(function* (
    targetId: string,
    releaseId: string,
    authorized: ReturnType<typeof sql>,
  ) {
    const [release] = yield* database.query(() =>
      db
        .select({
          number: projectReleases.number,
          collections: projectReleases.collections,
        })
        .from(projectReleases)
        .where(
          and(
            eq(projectReleases.id, releaseId),
            eq(projectReleases.targetId, targetId),
            authorized,
          ),
        ),
    );

    // Any release of the site, live or not; never another site's.
    if (!release) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return release;
  });

  /**
   * Makes an earlier (or later) release the live one. Auto publish turns off,
   * so the next save does not replace the release that was chosen.
   */
  const restoreRelease = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    releaseId: string,
  ) {
    const { project, actor, target, authorized } = yield* scope(
      projectId,
      partId,
    );
    const release = yield* requireRelease(target.id, releaseId, authorized);

    if (!target.siteSlug) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    // A release that shows live data goes live with what it is now.
    let shown: string | undefined;

    if (release.collections) {
      yield* siteData.requireCollections(
        projectId,
        releaseId,
        release.collections,
      );
      shown = yield* siteData.renderRelease(projectId, releaseId);
    }

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_releases WHERE id = ${releaseId} AND target_id = ${target.id})`,
      [
        db
          .update(partTargets)
          .set({ liveReleaseId: releaseId, autoPublish: false })
          .where(eq(partTargets.id, target.id)),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'project.release_restored',
          executionId: execution.id,
        }),
      ],
    );

    // An item changed before this release was live updated only the one that
    // was, so the data is checked once more.
    if (release.collections) {
      yield* followData(projectId, releaseId, shown);
    }

    return { liveReleaseId: releaseId, releaseNumber: release.number };
  });

  /** A release's published text files, for a read-only preview in Studio. */
  const readRelease = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    releaseId: string,
  ) {
    const { target, authorized } = yield* scope(projectId, partId);
    const release = yield* requireRelease(target.id, releaseId, authorized);

    if (release.collections) {
      yield* siteData.renderRelease(projectId, releaseId);
    }

    const prefix = releaseKey(projectId, releaseId, '');
    const keys = [...(yield* storage.list(prefix)).keys()];
    const decoder = new TextDecoder();
    const files = yield* Effect.forEach(
      keys.filter((key) => /\.(html|css)$/.test(key)),
      (key) =>
        storage.bytes(key).pipe(
          Effect.flatMap((bytes) =>
            bytes
              ? Effect.succeed({
                  path: key.slice(prefix.length),
                  body: decoder.decode(bytes),
                })
              : Effect.fail(new StorageError(undefined)),
          ),
        ),
      { concurrency: 4 },
    );

    return { number: release.number, files };
  });

  /**
   * One image a release published, from the release's own files, so its
   * preview keeps working after the library image is deleted. Null when the
   * release has no such image.
   */
  const readReleaseImage = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    releaseId: string,
    file: string,
  ) {
    const { target, authorized } = yield* scope(projectId, partId);
    yield* requireRelease(target.id, releaseId, authorized);

    return yield* storage.get(
      releaseKey(projectId, releaseId, `_site/images/${file}`),
    );
  });

  const exportRelease = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    releaseId: string,
  ) {
    const { project, target, authorized } = yield* scope(projectId, partId);
    const release = yield* requireRelease(target.id, releaseId, authorized);

    if (release.collections) {
      yield* siteData.renderRelease(projectId, releaseId);
    }

    const prefix = releaseKey(projectId, releaseId, '');
    const keys = [...(yield* storage.list(prefix)).keys()];
    const files: Record<string, Uint8Array> = {};

    for (const key of keys) {
      const bytes = yield* storage.bytes(key);

      if (!bytes) {
        return yield* Effect.fail(new StorageError(undefined));
      }

      files[key.slice(prefix.length)] = bytes;
    }

    files['README.md'] = strToU8(
      exportReadme(project.name, release.number, iconLicensesPath in files),
    );

    return {
      filename: `${target.siteSlug ?? slugFromName(project.name)}-release-${release.number}.zip`,
      bytes: zipSync(files),
    };
  });

  return {
    publish,
    unpublish,
    setAutoPublish,
    publishAfterSave,
    publishProjectAfterSave,
    listReleases,
    releasesUsingField,
    restoreRelease,
    readRelease,
    readReleaseImage,
    exportRelease,
  };
});

/** Instructions shipped beside an exported release. */
function exportReadme(name: string, number: number, licensed: boolean) {
  return `# ${name}, release #${number}

A static website exported from Texivora. Upload these files to any static host,
such as Cloudflare Pages, Netlify, GitHub Pages or an S3 bucket.

- \`index.html\` is the home page.
- Each other page is a folder with an \`index.html\`, such as \`about/index.html\`
  for \`/about/\`. Hosts that serve folder indexes need no configuration.
- \`404.html\` is the not-found page. Point your host's error page at it.
- \`500.html\` is for hosts that can show a page when loading one fails.
- Links between pages are root-relative, so serve the site from the root of its
  domain rather than a subfolder.${
    licensed
      ? `\n- \`${iconLicensesPath}\` has the licenses of the icons. Keep it with the site.`
      : ''
  }

The pages contain no scripts and need no server code. A page that reads its
address, as in \`/events/?type=music\`, or the time shows what it held without
one when it was exported.
`;
}

export class Sites extends Context.Service<Sites>()('@texivora/backend/Sites', {
  make: makeSites,
}) {
  static layer = Layer.effect(Sites, Sites.make);
}
