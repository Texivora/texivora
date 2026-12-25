import {
  auditEvents,
  draftChanges,
  drafts,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  createPageDocument,
  editPage,
  iconKey,
  missingTokens,
  nodeActions,
  type PageDocument,
  type PageEdit,
  PageEditError,
  PageSlugTakenError,
  pageAssetIds,
  pageDescription,
  pageDocument,
  pageIcons,
  pageName,
  pageSlug,
  pageTitle,
  partName,
} from '@texivora/kernel';
import { and, asc, desc, eq, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { findApprovedAgent } from '../agents/approved';
import { Config } from '../config/config';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { draftExpiry, insertDraft, openDrafts } from './draft-records';
import { DrawnSites } from './drawn-sites';
import { Execution } from './execution';
import { Icons } from './icons';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';
import { Pages } from './pages';
import { insertApp } from './parts';
import { SitePages, shownImages, siteFiles } from './site-pages';
import { Themes } from './themes';

/** How many pages an app has while it is a draft. */
const maximumPages = 20;
/** How often a change is made again when another one was saved first. */
const maximumTries = 3;

const appChange = z.strictObject({ name: partName });
const pageDetails = z.strictObject({
  name: pageName,
  slug: pageSlug.nullable(),
  title: pageTitle,
  description: pageDescription,
});
const pageChange = pageDetails.extend({ document: pageDocument });

type DraftPage = z.infer<typeof pageChange> & { id: string; revision: number };
type PageInput = {
  name?: string | undefined;
  /** Empty for the address its name gives it. */
  slug?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  edits?: readonly PageEdit[] | undefined;
};

/**
 * What a draft holds, by the revision of each thing in it. A person accepts
 * the version they looked at.
 */
function versionOf(changes: readonly { id: string; revision: number }[]) {
  return changes.map(({ id, revision }) => `${id}:${revision}`).join(' ');
}

/** A page with what is new about it. */
function changedPage(page: DraftPage, { edits, ...details }: PageInput) {
  const edited = editPage(page.document, edits ?? []);

  if (!edited.success) {
    return Effect.fail(new PageEditError({ problem: edited.problem }));
  }

  const { slug = page.slug, ...rest } = details;

  return Effect.succeed({
    ...page,
    ...Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    ),
    slug: slug || null,
    document: edited.document,
  });
}

/**
 * New apps that agents build for one person to look at. An app and its pages
 * have the IDs they will be saved with, so links between them already work.
 * Until the person accepts it, nothing in the project knows of it.
 */
const makeAppDrafts = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const themes = yield* Themes;
  const icons = yield* Icons;
  const sitePages = yield* SitePages;
  const drawnSites = yield* DrawnSites;
  const pagesService = yield* Pages;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  /** Who asks, for a project they can add an app to. */
  const scope = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'manage');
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

    return {
      actor,
      project,
      audit,
      authorized: ownsWorkspace(actor.id, project.workspaceId),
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

  /** What a draft holds, without its pages' documents. */
  const readDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const actor = yield* Actor;
    const changes = yield* query(() =>
      db
        .select({
          kind: draftChanges.kind,
          id: draftChanges.resourceId,
          revision: draftChanges.revision,
          name: sql<string>`json_extract(${draftChanges.document}, '$.name')`,
          agentId: drafts.agentId,
          expiresAt: drafts.expiresAt,
        })
        .from(draftChanges)
        .innerJoin(drafts, eq(drafts.id, draftChanges.draftId))
        .where(and(eq(drafts.id, draftId), openDrafts(actor.id, projectId)))
        .orderBy(asc(sql`${draftChanges}.rowid`)),
    );
    const app = changes.find(({ kind }) => kind === 'app');

    if (!app) {
      return yield* Effect.fail(new AppDraftError({ reason: 'missing' }));
    }

    return {
      app,
      pages: changes.filter(({ kind }) => kind === 'page'),
      version: versionOf(changes),
    };
  });

  /** The draft's pages in the order they were made, or only one of them. */
  const readPages = Effect.fnUntraced(function* (
    draftId: string,
    pageId?: string,
  ) {
    const rows = yield* query(() =>
      db
        .select({
          id: draftChanges.resourceId,
          revision: draftChanges.revision,
          document: draftChanges.document,
        })
        .from(draftChanges)
        .where(
          and(
            eq(draftChanges.draftId, draftId),
            eq(draftChanges.kind, 'page'),
            pageId ? eq(draftChanges.resourceId, pageId) : undefined,
          ),
        )
        .orderBy(asc(sql`rowid`)),
    );

    return yield* Effect.forEach(rows, ({ id, revision, document }) =>
      parseInput(pageChange, JSON.parse(document)).pipe(
        Effect.map((page): DraftPage => ({ ...page, id, revision })),
      ),
    );
  });

  /** Whether pages of the draft can be saved in the project as it is now. */
  const checkPages = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly DraftPage[],
    linked: readonly { id: string }[],
  ) {
    const { guard, expanded } = yield* pagesService.checkContents(
      projectId,
      partId,
      pages,
    );
    const { theme } = yield* themes.currentTheme(projectId);
    const shown = { nodes: expanded.flatMap(({ nodes }) => nodes) };
    const used = pageIcons(shown);
    const drawings = yield* icons.drawings(projectId, used);
    const assets = pageAssetIds(shown);
    const library =
      assets.length > 0
        ? yield* sitePages.libraryImages(projectId, assets)
        : [];
    const problems = [
      {
        text: 'The theme has no such token',
        ids: expanded.flatMap((document) => missingTokens(document, theme)),
      },
      {
        text: 'No installed icon pack has this icon',
        ids: used.map(iconKey).filter((key) => !drawings.icons.has(key)),
      },
      {
        text: 'The project has no image with this ID',
        ids: assets.filter(
          (id) => !library.some((asset) => asset.id === id && !asset.deletedAt),
        ),
      },
      {
        text: 'The draft has no page with this ID to link to',
        ids: shown.nodes
          .flatMap(nodeActions)
          .flatMap((action) =>
            action.type === 'navigate' &&
            !linked.some(({ id }) => id === action.pageId)
              ? [action.pageId]
              : [],
          ),
      },
    ].filter(({ ids }) => ids.length > 0);

    if (problems.length > 0) {
      return yield* Effect.fail(
        new PageEditError({
          problem: problems
            .map(({ text, ids }) => `${text}: ${[...new Set(ids)].join(', ')}.`)
            .join('\n'),
        }),
      );
    }

    return guard;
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
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openDrafts(actor.id, projectId)}) AND ${guard}`,
      [
        db.update(drafts).set({ expiresAt }).where(eq(drafts.id, draftId)),
        ...statements,
        audit('app_draft.changed'),
      ],
    );

    return expiresAt;
  });

  /** Whether no other page of a draft has the address. */
  function slugFree(draftId: string, pageId: string, slug: string | null) {
    return slug === null
      ? sql`TRUE`
      : sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page' AND resource_id <> ${pageId} AND json_extract(document, '$.slug') = ${slug})`;
  }

  const requireSlug = Effect.fnUntraced(function* (
    draftId: string,
    pageId: string,
    slug: string | null,
  ) {
    const [state] = yield* query(() =>
      db
        .select({
          free: sql<number>`${slugFree(draftId, pageId, slug)}`.as('free'),
        })
        .from(drafts)
        .where(eq(drafts.id, draftId)),
    );

    if (state && !state.free) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }
  });

  function storedPage({ id: _, revision: __, ...page }: DraftPage) {
    return JSON.stringify(page);
  }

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

  /** The person's open drafts in the project, the newest first. */
  const listDrafts = Effect.fnUntraced(function* (projectId: string) {
    const { actor } = yield* scope(projectId);
    const rows = yield* query(() =>
      db
        .select({
          draftId: drafts.id,
          agentId: drafts.agentId,
          expiresAt: drafts.expiresAt,
          kind: draftChanges.kind,
          id: draftChanges.resourceId,
          name: sql<string>`json_extract(${draftChanges.document}, '$.name')`,
        })
        .from(drafts)
        .innerJoin(draftChanges, eq(draftChanges.draftId, drafts.id))
        .where(openDrafts(actor.id, projectId))
        .orderBy(
          desc(drafts.createdAt),
          desc(sql`${drafts}.rowid`),
          asc(sql`${draftChanges}.rowid`),
        ),
    );

    return rows
      .filter(({ kind }) => kind === 'app')
      .map(({ draftId, agentId, expiresAt, name }) => ({
        id: draftId,
        name,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        expiresAt: expiresAt.toISOString(),
        pages: rows
          .filter((row) => row.draftId === draftId && row.kind === 'page')
          .map((page) => ({ id: page.id, name: page.name })),
      }));
  });

  /** Starts a Web app with an empty Home page. */
  const startDraft = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
  ) {
    const agent = yield* requireAgent;
    const { actor, audit, authorized } = yield* scope(projectId);
    const app = yield* parseInput(appChange, { name });
    const id = crypto.randomUUID();
    const pageId = crypto.randomUUID();
    const now = new Date();

    yield* commit(authorized, [
      ...insertDraft(
        db,
        { id, projectId, ownerId: actor.id, agentId: agent.id, now },
        [
          {
            kind: 'app',
            resourceId: crypto.randomUUID(),
            revision: 1,
            document: JSON.stringify(app),
          },
          {
            kind: 'page',
            resourceId: pageId,
            revision: 1,
            document: JSON.stringify({
              name: 'Home',
              slug: null,
              title: '',
              description: '',
              document: createPageDocument(),
            }),
          },
        ],
      ),
      audit('app_draft.started'),
    ]);

    return {
      draftId: id,
      homePageId: pageId,
      reviewAt: `${origin}/projects/${projectId}/drafts/${id}`,
      expiresAt: draftExpiry(now).toISOString(),
    };
  });

  const addPage = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: PageInput & { name: string },
  ) {
    yield* requireAgent;
    yield* scope(projectId);
    const pageId = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const { app, pages } = yield* readDraft(projectId, draftId);

        if (pages.length >= maximumPages) {
          return yield* Effect.fail(new AppDraftError({ reason: 'limit' }));
        }

        const page = yield* changedPage(
          {
            id: pageId,
            revision: 1,
            name: input.name,
            slug: null,
            title: '',
            description: '',
            document: createPageDocument(),
          },
          input,
        );
        yield* checkPages(projectId, app.id, [page], [...pages, page]);
        yield* requireSlug(draftId, pageId, page.slug);
        yield* writeDraft(
          projectId,
          draftId,
          sql`(SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page') < ${maximumPages} AND ${slugFree(draftId, pageId, page.slug)}`,
          [
            db.insert(draftChanges).values({
              draftId,
              kind: 'page',
              resourceId: pageId,
              revision: 1,
              document: storedPage(page),
            }),
          ],
        );

        return page;
      }),
    );
  });

  /** Changes a page's details, and makes edits to what is on it. */
  const changePage = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    pageId: string,
    input: PageInput,
  ) {
    yield* requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { app, pages } = yield* readDraft(projectId, draftId);
        const [saved] = yield* readPages(draftId, pageId);

        if (!saved) {
          return yield* Effect.fail(new AppDraftError({ reason: 'page' }));
        }

        const page = yield* changedPage(saved, input);
        yield* checkPages(projectId, app.id, [page], pages);
        yield* requireSlug(draftId, pageId, page.slug);
        const revision = saved.revision + 1;
        const own = and(
          eq(draftChanges.draftId, draftId),
          eq(draftChanges.kind, 'page'),
          eq(draftChanges.resourceId, pageId),
        );
        yield* writeDraft(
          projectId,
          draftId,
          sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${own} AND revision = ${saved.revision}) AND ${slugFree(draftId, pageId, page.slug)}`,
          [
            db
              .update(draftChanges)
              .set({ revision, document: storedPage(page) })
              .where(own),
          ],
        );

        return { ...page, revision };
      }),
    );
  });

  const removePage = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    pageId: string,
  ) {
    yield* requireAgent;
    yield* scope(projectId);

    yield* retried(
      Effect.gen(function* () {
        const { pages } = yield* readDraft(projectId, draftId);

        if (!pages.some(({ id }) => id === pageId)) {
          return yield* Effect.fail(new AppDraftError({ reason: 'page' }));
        }

        if (pages.length === 1) {
          return yield* Effect.fail(new AppDraftError({ reason: 'last' }));
        }

        const others = and(
          eq(draftChanges.draftId, draftId),
          eq(draftChanges.kind, 'page'),
          sql`${draftChanges.resourceId} <> ${pageId}`,
        );
        const linking = sql`${others} AND instr(document, ${pageId}) > 0`;
        const links = yield* query(() =>
          db
            .select({
              name: sql<string>`json_extract(${draftChanges.document}, '$.name')`,
            })
            .from(draftChanges)
            .where(linking),
        );

        if (links.length > 0) {
          return yield* Effect.fail(
            new PageEditError({
              problem: `Other pages link to this one. Change their links first: ${links.map(({ name }) => name).join(', ')}.`,
            }),
          );
        }

        yield* writeDraft(
          projectId,
          draftId,
          sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${others}) AND NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${linking})`,
          [
            db
              .delete(draftChanges)
              .where(
                and(
                  eq(draftChanges.draftId, draftId),
                  eq(draftChanges.kind, 'page'),
                  eq(draftChanges.resourceId, pageId),
                ),
              ),
          ],
        );
      }),
    );
  });

  const readPage = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    pageId: string,
  ) {
    yield* scope(projectId);
    const { app } = yield* readDraft(projectId, draftId);
    const [page] = yield* readPages(draftId, pageId);

    if (!page) {
      return yield* Effect.fail(new AppDraftError({ reason: 'page' }));
    }

    return { ...page, partId: app.id };
  });

  /** The app's site as publishing it now would make it, to look through. */
  const previewDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { project } = yield* scope(projectId);
    const { app, version } = yield* readDraft(projectId, draftId);
    const { site, drawn } = yield* drawnSites.drawSite(
      project,
      app.id,
      yield* readPages(draftId),
    );
    const images = yield* sitePages.libraryImages(
      projectId,
      shownImages(drawn),
    );

    return {
      name: app.name,
      agent: findApprovedAgent(app.agentId)?.name ?? app.agentId,
      expiresAt: app.expiresAt.toISOString(),
      version,
      pages: site.pages.map(({ id, name, slug }) => ({ id, name, slug })),
      files: siteFiles(site, drawn, images),
    };
  });

  /**
   * Adds the app to the project, all of it or none, if the draft still is what
   * the person looked at. It publishes nothing.
   */
  const acceptDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    version: string,
  ) {
    yield* requirePerson;
    const { actor, audit, authorized } = yield* scope(projectId);
    const draft = yield* readDraft(projectId, draftId);
    const { app } = draft;

    if (draft.version !== version) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    const pages = yield* readPages(draftId);
    const valid = yield* checkPages(projectId, app.id, pages, pages);
    const revisions = JSON.stringify(
      [app, ...pages].map(({ id, revision }) => ({ id, revision })),
    );
    const unchanged = sql`(SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId}) = ${pages.length + 1} AND NOT EXISTS (SELECT 1 FROM json_each(${revisions}) seen WHERE NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND resource_id = json_extract(seen.value, '$.id') AND revision = json_extract(seen.value, '$.revision')))`;
    const now = Date.now();
    const page = (field: string) =>
      sql<string>`json_extract(${draftChanges.document}, ${`$.${field}`})`;
    const ofPages = and(
      eq(draftChanges.draftId, draftId),
      eq(draftChanges.kind, 'page'),
    );
    // Copied inside the database, however many pages there are.
    const [, records] = yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openDrafts(actor.id, projectId)}) AND ${unchanged} AND ${valid}`,
      [
        ...insertApp(db, {
          id: app.id,
          applicationId: projectId,
          kind: 'web',
          name: app.name,
        }),
        db.insert(projectPages).select(
          db
            .select({
              id: draftChanges.resourceId,
              applicationId: sql<string>`${projectId}`.as('application_id'),
              partId: sql<string>`${app.id}`.as('part_id'),
              name: page('name').as('name'),
              revision: sql<number>`1`.as('page_revision'),
              slug: page('slug').as('slug'),
              deletedAt: sql<null>`NULL`.as('deleted_at'),
              // Pages keep their order, which follows when they were made.
              createdAt:
                sql<Date>`${now} + row_number() OVER (ORDER BY rowid)`.as(
                  'created_at',
                ),
            })
            .from(draftChanges)
            .where(ofPages),
        ),
        db.insert(pageRevisions).select(
          db
            .select({
              pageId: draftChanges.resourceId,
              applicationId: sql<string>`${projectId}`.as('application_id'),
              revision: sql<number>`1`.as('page_revision'),
              name: page('name').as('name'),
              document: page('document').as('page_document'),
              title: sql<string>`nullif(${page('title')}, '')`.as('title'),
              description: sql<string>`nullif(${page('description')}, '')`.as(
                'description',
              ),
              actorId: sql<string>`${actor.id}`.as('actor_id'),
              autosaveStartedAt: sql<null>`NULL`.as('autosave_started_at'),
              createdAt: sql<Date>`${now}`.as('created_at'),
            })
            .from(draftChanges)
            .where(ofPages),
        ),
        db.delete(drafts).where(eq(drafts.id, draftId)),
        audit('app_draft.accepted'),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on a change that
        // was saved since.
        () => Effect.fail(new AppDraftError({ reason: 'changed' })),
      ),
    );

    return records[0]!;
  });

  const discardDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    yield* requirePerson;
    const { audit, authorized } = yield* scope(projectId);
    yield* readDraft(projectId, draftId);
    yield* commit(authorized, [
      db.delete(drafts).where(eq(drafts.id, draftId)),
      audit('app_draft.discarded'),
    ]);
  });

  return {
    listDrafts,
    startDraft,
    addPage,
    changePage,
    removePage,
    readPage,
    previewDraft,
    acceptDraft,
    discardDraft,
  };
});

export class AppDrafts extends Context.Service<AppDrafts>()(
  '@texivora/backend/AppDrafts',
  { make: makeAppDrafts },
) {
  static layer = Layer.effect(AppDrafts, AppDrafts.make);
}
