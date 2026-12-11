import {
  applications,
  auditEvents,
  pageRevisions,
  projectPages,
  projectReleases,
  user,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  InvalidPageLinkError,
  PlatformError,
  pageDocument,
  releaseKey,
  SiteSlugTakenError,
  siteSlug,
  slugFromName,
  supportsPages,
} from '@texivora/kernel';
import { rendererVersion, renderSite } from '@texivora/page-renderer';
import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { strToU8, zipSync } from 'fflate';
import { StorageError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';
import { SiteStorage } from './site-storage';

// Gives each page without a pinned slug a unique one derived from its name.
function assignSlugs<
  Page extends { id: string; name: string; slug: string | null },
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

    const base = slugFromName(page.name);
    let candidate = base;

    for (let suffix = 2; used.has(candidate); suffix += 1) {
      candidate = `${base.slice(0, 60).replace(/-+$/, '')}-${suffix}`;
    }

    used.add(candidate);

    return { ...page, assigned: candidate, isNew: true, unpin: false };
  });
}

const makeSites = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const storage = yield* SiteStorage;
  const { db } = database;
  const { logger } = execution;

  const scope = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'manage',
    );

    if (!supportsPages(project.projectType)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      project,
      actor,
      authorized: sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${projectId} AND project_type IN ('application', 'static-site'))`,
    };
  });

  const slugTaken = (slug: string, projectId: string) =>
    database
      .query(() =>
        db
          .select({ id: applications.id })
          .from(applications)
          .where(
            and(
              eq(applications.siteSlug, slug),
              ne(applications.id, projectId),
            ),
          ),
      )
      .pipe(Effect.map((rows) => rows.length > 0));

  const publish = Effect.fnUntraced(function* (
    projectId: string,
    input: { siteSlug?: unknown; autoPublish?: boolean | undefined },
    options: { automatic?: boolean } = {},
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    // A project keeps the address it already has, even one a later rule
    // refuses, such as a slug ending in -v<n> from before version addresses.
    const slug =
      project.siteSlug &&
      (input.siteSlug === undefined || input.siteSlug === project.siteSlug)
        ? project.siteSlug
        : yield* parseInput(siteSlug, input.siteSlug);

    if (yield* slugTaken(slug, projectId)) {
      return yield* Effect.fail(new SiteSlugTakenError(undefined));
    }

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
            isNull(projectPages.deletedAt),
          ),
        )
        .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
    );
    const homeId = rows.some((row) => row.id === projectId)
      ? projectId
      : rows[0]?.id;

    if (!homeId) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const pages = assignSlugs(rows, homeId);
    const documents = yield* Effect.forEach(pages, (page) =>
      parseInput(pageDocument, JSON.parse(page.document)),
    );
    const ids = new Set(pages.map((page) => page.id));
    const deadLink = documents.some((document) =>
      document.nodes.some(
        (node) =>
          node.action?.type === 'navigate' && !ids.has(node.action.pageId),
      ),
    );

    if (deadLink) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    const files = renderSite({
      name: project.name,
      description: project.description,
      pages: pages.map((page, index) => ({
        id: page.id,
        name: page.name,
        slug: page.assigned,
        document: documents[index]!,
        title: page.title,
        description: page.description,
      })),
    });
    const releaseId = crypto.randomUUID();
    const size = files.reduce(
      (total, file) => total + new TextEncoder().encode(file.body).byteLength,
      0,
    );

    // Unreferenced files from a failed commit are never served.
    yield* Effect.forEach(
      files,
      (file) =>
        storage.put(
          releaseKey(projectId, releaseId, file.path),
          file.body,
          file.contentType,
        ),
      { concurrency: 4 },
    );

    const pinned = pages.filter((page) => page.isNew);
    const unpinned = pages.filter((page) => page.unpin);
    const [, release] = yield* database
      .commit(
        sql`${authorized} AND NOT EXISTS (SELECT 1 FROM applications WHERE site_slug = ${slug} AND id <> ${projectId})${
          // A rollback or unpublish while this was uploading turned auto
          // publish off, and wins.
          options.automatic
            ? sql` AND EXISTS (SELECT 1 FROM applications WHERE id = ${projectId} AND auto_publish = 1 AND live_release_id IS NOT NULL)`
            : sql``
        }`,
        [
          db
            .insert(projectReleases)
            .values({
              id: releaseId,
              applicationId: projectId,
              number: sql`(SELECT COALESCE(MAX(number), 0) + 1 FROM project_releases WHERE application_id = ${projectId})`,
              actorId: actor.id,
              rendererVersion,
              documentVersion: 4,
              pages: JSON.stringify(
                pages.map((page) => ({
                  pageId: page.id,
                  revision: page.revision,
                  slug: page.assigned,
                })),
              ),
              size,
            })
            .returning(),
          db
            .update(applications)
            .set({
              siteSlug: slug,
              liveReleaseId: releaseId,
              ...(input.autoPublish === undefined
                ? {}
                : { autoPublish: input.autoPublish }),
            })
            .where(eq(applications.id, projectId)),
          ...unpinned.map((page) =>
            db
              .update(projectPages)
              .set({ slug: null })
              .where(
                and(
                  eq(projectPages.id, page.id),
                  eq(projectPages.applicationId, projectId),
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
                  eq(projectPages.applicationId, projectId),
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
            slugTaken(slug, projectId).pipe(
              Effect.flatMap((taken) =>
                Effect.fail(taken ? new SiteSlugTakenError(undefined) : error),
              ),
            ),
        ),
      );

    return { siteSlug: slug, release: release[0]! };
  });

  const unpublish = Effect.fnUntraced(function* (projectId: string) {
    const { project, actor, authorized } = yield* scope(projectId);

    yield* database.commit(authorized, [
      db
        .update(applications)
        // A site that is not live has nothing to keep up to date.
        .set({ liveReleaseId: null, autoPublish: false })
        .where(eq(applications.id, projectId)),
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
    autoPublish: boolean,
  ) {
    const { project, actor, authorized } = yield* scope(projectId);

    yield* database.commit(authorized, [
      db
        .update(applications)
        .set({ autoPublish })
        .where(eq(applications.id, projectId)),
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
  const publishAfterSave = (projectId: string) =>
    Effect.gen(function* () {
      const { project } = yield* scope(projectId);

      if (!project.autoPublish || !project.liveReleaseId) {
        return null;
      }

      const outcome = yield* publish(projectId, {}, { automatic: true }).pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (error) =>
            // Auto publish was turned off meanwhile, so there is nothing to
            // report; anything else is a real failure.
            scope(projectId).pipe(
              Effect.flatMap(({ project: current }) =>
                current.autoPublish && current.liveReleaseId
                  ? Effect.fail(error)
                  : Effect.succeed(null),
              ),
            ),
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

  const releaseColumns = {
    id: projectReleases.id,
    number: projectReleases.number,
    actorId: projectReleases.actorId,
    actorName: user.name,
    size: projectReleases.size,
    pages: projectReleases.pages,
    createdAt: projectReleases.createdAt,
  };

  // Each release lists the page revisions it contains, so Studio can tell
  // when saved pages differ from the live site.
  function presentRelease({
    pages,
    ...release
  }: {
    pages: string;
    id: string;
    number: number;
    actorId: string;
    actorName: string;
    size: number;
    createdAt: Date;
  }) {
    const contents = JSON.parse(pages) as {
      pageId: string;
      revision: number;
      slug: string;
    }[];

    return { ...release, pages: contents, pageCount: contents.length };
  }

  /** The newest releases, up to `limit`, with the total and the live one. */
  const listReleases = Effect.fnUntraced(function* (
    projectId: string,
    limit = 10,
  ) {
    const { project, authorized } = yield* scope(projectId);
    const [releases, counts, live] = yield* Effect.all([
      database.query(() =>
        db
          .select(releaseColumns)
          .from(projectReleases)
          .innerJoin(user, eq(user.id, projectReleases.actorId))
          .where(and(eq(projectReleases.applicationId, projectId), authorized))
          .orderBy(desc(projectReleases.number))
          .limit(limit),
      ),
      database.query(() =>
        db
          .select({ total: sql<number>`count(*)` })
          .from(projectReleases)
          .where(and(eq(projectReleases.applicationId, projectId), authorized)),
      ),
      // The live release may be older than the newest few after a rollback.
      project.liveReleaseId
        ? database.query(() =>
            db
              .select(releaseColumns)
              .from(projectReleases)
              .innerJoin(user, eq(user.id, projectReleases.actorId))
              .where(
                and(
                  eq(projectReleases.id, project.liveReleaseId!),
                  eq(projectReleases.applicationId, projectId),
                  authorized,
                ),
              ),
          )
        : Effect.succeed([]),
    ]);

    return {
      siteSlug: project.siteSlug,
      liveReleaseId: project.liveReleaseId,
      autoPublish: project.autoPublish,
      total: counts[0]?.total ?? 0,
      live: live[0] ? presentRelease(live[0]) : null,
      releases: releases.map(presentRelease),
    };
  });

  const requireRelease = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    authorized: ReturnType<typeof sql>,
  ) {
    const [release] = yield* database.query(() =>
      db
        .select({ number: projectReleases.number })
        .from(projectReleases)
        .where(
          and(
            eq(projectReleases.id, releaseId),
            eq(projectReleases.applicationId, projectId),
            authorized,
          ),
        ),
    );

    // Any release of the project, live or not; never another project's.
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
    releaseId: string,
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    const release = yield* requireRelease(projectId, releaseId, authorized);

    if (!project.siteSlug) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_releases WHERE id = ${releaseId} AND application_id = ${projectId})`,
      [
        db
          .update(applications)
          .set({ liveReleaseId: releaseId, autoPublish: false })
          .where(eq(applications.id, projectId)),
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

    return { liveReleaseId: releaseId, releaseNumber: release.number };
  });

  /** A release's published text files, for a read-only preview in Studio. */
  const readRelease = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
  ) {
    const { authorized } = yield* scope(projectId);
    const release = yield* requireRelease(projectId, releaseId, authorized);
    const prefix = releaseKey(projectId, releaseId, '');
    const keys = yield* storage.list(prefix);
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

  const exportRelease = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
  ) {
    const { project, authorized } = yield* scope(projectId);
    const release = yield* requireRelease(projectId, releaseId, authorized);
    const prefix = releaseKey(projectId, releaseId, '');
    const keys = yield* storage.list(prefix);
    const files: Record<string, Uint8Array> = {
      'README.md': strToU8(exportReadme(project.name, release.number)),
    };

    for (const key of keys) {
      const bytes = yield* storage.bytes(key);

      if (!bytes) {
        return yield* Effect.fail(new StorageError(undefined));
      }

      files[key.slice(prefix.length)] = bytes;
    }

    return {
      filename: `${project.siteSlug ?? slugFromName(project.name)}-release-${release.number}.zip`,
      bytes: zipSync(files),
    };
  });

  return {
    publish,
    unpublish,
    setAutoPublish,
    publishAfterSave,
    listReleases,
    restoreRelease,
    readRelease,
    exportRelease,
  };
});

/** Instructions shipped beside an exported release. */
function exportReadme(name: string, number: number) {
  return `# ${name}, release #${number}

A static website exported from Texivora. Upload these files to any static host,
such as Cloudflare Pages, Netlify, GitHub Pages or an S3 bucket.

- \`index.html\` is the home page.
- Each other page is a folder with an \`index.html\`, such as \`about/index.html\`
  for \`/about/\`. Hosts that serve folder indexes need no configuration.
- \`404.html\` is the not-found page. Point your host's error page at it.
- Links between pages are root-relative, so serve the site from the root of its
  domain rather than a subfolder.

The pages contain no scripts and need no server code.
`;
}

export class Sites extends Context.Service<Sites>()('@texivora/backend/Sites', {
  make: makeSites,
}) {
  static layer = Layer.effect(Sites, Sites.make);
}
