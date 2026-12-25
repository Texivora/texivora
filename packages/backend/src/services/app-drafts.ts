import {
  draftChanges,
  drafts,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  type Component,
  componentKey,
  componentsDocument,
  componentsDocumentVersion,
  createPageDocument,
  editPage,
  freeName,
  InvalidPageLinkError,
  iconKey,
  itemPageAddress,
  missingTokens,
  nodeActions,
  PageDataBrokenError,
  type PageDocument,
  type PageEdit,
  PageEditError,
  PageSlugTakenError,
  pageAddressSlug,
  pageAssetIds,
  pageIcons,
  partName,
} from '@texivora/kernel';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { findApprovedAgent } from '../agents/approved';
import { Config } from '../config/config';
import { Database } from './database';
import { DraftData } from './draft-data';
import { DraftImages } from './draft-images';
import {
  type Drafted,
  draftExpiry,
  insertDraft,
  openDrafts,
} from './draft-records';
import { DraftRedirects } from './draft-redirects';
import {
  type DraftComponent,
  type DraftContents,
  type DraftKind,
  type DraftPage,
  DraftStore,
  roomInDraft,
} from './draft-store';
import { DrawnSites } from './drawn-sites';
import { Icons } from './icons';
import { parseInput } from './input';
import { Pages } from './pages';
import { insertApp } from './parts';
import { savedComponents, writeComponents } from './saved-components';
import { SiteData } from './site-data';
import { SitePages, shownImages, siteFiles } from './site-pages';
import { Themes } from './themes';

/** How many pages an app has while it is a draft. */
const maximumPages = 20;
/** How many components of its own an app has while it is a draft. */
const maximumComponents = 30;

const appChange = z.strictObject({ name: partName });

type PageInput = {
  name?: string | undefined;
  /** Empty for the address its name gives it. */
  slug?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  /** The collection it is made for each item of. Empty for one page. */
  itemsOf?: string | undefined;
  edits?: readonly PageEdit[] | undefined;
};
type ComponentInput = {
  name?: string | undefined;
  /** All of its props, checked with the rest of the component. */
  props?: readonly unknown[] | undefined;
  edits?: readonly PageEdit[] | undefined;
};

/** A page with what is new about it. */
function changedPage(
  page: DraftPage,
  { edits, itemsOf, ...details }: PageInput,
) {
  const edited = editPage(page.document, edits ?? []);

  if (!edited.success) {
    return Effect.fail(new PageEditError({ problem: edited.problem }));
  }

  const { slug = pageAddressSlug(page.slug ?? ''), ...rest } = details;
  const { itemsOf: before, ...single } = edited.document;
  const collection = itemsOf ?? before;

  return Effect.succeed({
    ...page,
    ...Object.fromEntries(
      Object.entries(rest).filter(([, value]) => value !== undefined),
    ),
    // A page made for each item is served under its slug, not at it.
    slug: (collection && slug ? itemPageAddress(slug) : slug) || null,
    document: collection ? { ...single, itemsOf: collection } : single,
  });
}

/** A component with what is new about it, beside the others a page can use. */
function changedComponent(
  { revision, ...item }: DraftComponent,
  { name = item.name, props = item.props, edits = [] }: ComponentInput,
  others: readonly Component[],
) {
  const edited = editPage(item.design, edits);

  if (!edited.success) {
    return Effect.fail(new PageEditError({ problem: edited.problem }));
  }

  const parsed = componentsDocument.safeParse({
    version: componentsDocumentVersion,
    components: [...others, { ...item, name, props, design: edited.document }],
  });
  const changed = parsed.data?.components.at(-1);

  if (!changed) {
    return Effect.fail(
      new PageEditError({
        problem: (parsed.error?.issues ?? [])
          .slice(0, 5)
          .map(({ path, message }) =>
            // Without the component's own place among the others.
            [path.slice(2).join('.'), message].filter(Boolean).join(': '),
          )
          .join('\n'),
      }),
    );
  }

  return Effect.succeed({ ...changed, revision });
}

/** An empty design of the size Studio starts with, but with no color yet. */
function newDesign() {
  const design = createPageDocument();

  return {
    ...design,
    nodes: design.nodes.map((root) => ({
      ...root,
      width: { mode: 'fixed' as const, value: 320 },
      height: { mode: 'hug' as const, min: 120 },
      appearance: { ...root.appearance, fill: 'transparent' },
    })),
  };
}

/** A component's design, to check as if it was a page. */
function asPage({ id, name, design }: Component) {
  return { id, name, document: design };
}

/** The project's components with the draft's, each under a name of its own. */
function joinedComponents(
  saved: readonly Component[],
  drafted: readonly DraftComponent[],
) {
  return drafted.reduce<Component[]>(
    (all, { revision: _, ...item }) => {
      const names = all.map(({ name }) => name);
      const taken = names.map(componentKey).includes(componentKey(item.name));

      // The project got one of that name since the agent chose it.
      return [
        ...all,
        { ...item, name: taken ? freeName(names, item.name) : item.name },
      ];
    },
    [...saved],
  );
}

/**
 * New apps that agents build for one person to look at. Until the person
 * accepts one, nothing in the project knows of it.
 */
const makeAppDrafts = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query, commit } = database;
  const store = yield* DraftStore;
  const { scope, readDraft, readPages, readDrafted, retried } = store;
  const draftData = yield* DraftData;
  const draftImages = yield* DraftImages;
  const draftRedirects = yield* DraftRedirects;
  const themes = yield* Themes;
  const icons = yield* Icons;
  const sitePages = yield* SitePages;
  const siteData = yield* SiteData;
  const drawnSites = yield* DrawnSites;
  const pagesService = yield* Pages;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  // The project's own, without checking who asks.
  const projectComponents = (projectId: string) =>
    savedComponents(projectId).pipe(Effect.provideService(Database, database));

  /**
   * Whether pages and designs of the draft can be saved in the project as it
   * is now, with links to its `linked` pages and what else is `drafted`.
   */
  const checkPages = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly { id: string; name: string; document: PageDocument }[],
    linked: readonly { id: string }[],
    drafted: Drafted,
  ) {
    const { guard, expanded } = yield* pagesService
      .checkContents(projectId, partId, pages, drafted)
      .pipe(
        Effect.catchIf(
          (error) => error instanceof InvalidPageLinkError,
          () =>
            Effect.fail(
              new PageEditError({
                problem:
                  'An element uses a variable that this app does not have, or a condition on a column that its variable does not have.',
              }),
            ),
        ),
      );

    yield* siteData
      .pagesVariables(
        projectId,
        partId,
        pages.map((page, index) => ({ ...page, document: expanded[index]! })),
        drafted,
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof PageDataBrokenError,
          ({ details }) =>
            Effect.fail(
              new PageEditError({
                problem: `${details.pages.join(', ')}: shows a column that its variable does not have, or is made for the items of a collection that is not there.`,
              }),
            ),
        ),
      );

    const { theme } = yield* themes.currentTheme(projectId);
    const shown = { nodes: expanded.flatMap(({ nodes }) => nodes) };
    const used = pageIcons(shown);
    const drawings = yield* icons.drawings(projectId, used);
    const assets = pageAssetIds(shown);
    const library =
      assets.length > 0
        ? yield* sitePages.libraryImages(projectId, assets, drafted.draftId)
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
        text: 'Neither the library nor the draft has an image with this ID',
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
    return page;
  }

  function storedComponent({ name, props, design }: DraftComponent) {
    return { name, props, design };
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

    function ofKind(draftId: string, kind: DraftKind) {
      return rows
        .filter((row) => row.draftId === draftId && row.kind === kind)
        .map(({ id, name }) => ({ id, name }));
    }

    return rows
      .filter(({ kind }) => kind === 'app')
      .map(({ draftId, agentId, expiresAt, name }) => ({
        id: draftId,
        name,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        expiresAt: expiresAt.toISOString(),
        pages: ofKind(draftId, 'page'),
        components: ofKind(draftId, 'component'),
        collections: ofKind(draftId, 'collection'),
        variables: ofKind(draftId, 'variable'),
      }));
  });

  /** Starts a Web app with an empty Home page. */
  const startDraft = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
  ) {
    const agent = yield* store.requireAgent;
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
    yield* store.requireAgent;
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
        yield* checkPages(
          projectId,
          app.id,
          [page],
          [...pages, page],
          yield* readDrafted(draftId, app.id),
        );
        yield* requireSlug(draftId, pageId, page.slug);
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'page', id: pageId, document: storedPage(page) },
          sql`${roomInDraft(draftId, 'page', maximumPages)} AND ${slugFree(draftId, pageId, page.slug)}`,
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
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { app, pages } = yield* readDraft(projectId, draftId);
        const [saved] = yield* readPages(draftId, pageId);

        if (!saved) {
          return yield* Effect.fail(new AppDraftError({ reason: 'page' }));
        }

        const page = yield* changedPage(saved, input);
        yield* checkPages(
          projectId,
          app.id,
          [page],
          pages,
          yield* readDrafted(draftId, app.id),
        );
        yield* requireSlug(draftId, pageId, page.slug);
        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'page',
          saved,
          storedPage(page),
          slugFree(draftId, pageId, page.slug),
        );

        return { ...page, revision };
      }),
    );
  });

  function removePage(projectId: string, draftId: string, pageId: string) {
    return store.removeChange(projectId, draftId, 'page', pageId);
  }

  function removeComponent(
    projectId: string,
    draftId: string,
    componentId: string,
  ) {
    return store.removeChange(projectId, draftId, 'component', componentId);
  }

  /** A component with its changes, once it can be saved in the project. */
  const checkedComponent = Effect.fnUntraced(function* (
    projectId: string,
    { app, pages }: { app: { id: string }; pages: readonly { id: string }[] },
    saved: DraftComponent,
    input: ComponentInput,
    drafted: DraftContents,
  ) {
    const others = drafted.components
      .filter(({ id }) => id !== saved.id)
      .map(({ revision: _, ...item }): Component => item);
    const { components } = yield* projectComponents(projectId);
    const item = yield* changedComponent(saved, input, [
      ...components.components,
      ...others,
    ]);
    yield* checkPages(projectId, app.id, [asPage(item)], pages, {
      ...drafted,
      components: [...others, item],
    });

    return item;
  });

  const addComponent = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: ComponentInput & { name: string },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const id = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const draft = yield* readDraft(projectId, draftId);

        if (draft.components.length >= maximumComponents) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'components' }),
          );
        }

        const item = yield* checkedComponent(
          projectId,
          draft,
          {
            id,
            revision: 1,
            name: input.name,
            scope: { apps: [draft.app.id] },
            design: newDesign(),
            props: [],
          },
          input,
          yield* readDrafted(draftId, draft.app.id),
        );
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'component', id, document: storedComponent(item) },
          roomInDraft(draftId, 'component', maximumComponents),
        );

        return item;
      }),
    );
  });

  /** Changes a component, and with it every copy the draft has of it. */
  const changeComponent = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    componentId: string,
    input: ComponentInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const draft = yield* readDraft(projectId, draftId);
        const drafted = yield* readDrafted(draftId, draft.app.id);
        const saved = drafted.components.find(({ id }) => id === componentId);

        if (!saved) {
          return yield* Effect.fail(new AppDraftError({ reason: 'component' }));
        }

        const item = yield* checkedComponent(
          projectId,
          draft,
          saved,
          input,
          drafted,
        );
        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'component',
          saved,
          storedComponent(item),
        );

        return { ...item, revision };
      }),
    );
  });

  /** What only the draft has for its pages to use. */
  const readContents = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    yield* scope(projectId);
    const { app } = yield* readDraft(projectId, draftId);

    return yield* readDrafted(draftId, app.id);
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

    return {
      ...page,
      partId: app.id,
      drafted: yield* readDrafted(draftId, app.id),
    };
  });

  /** The app's site as publishing it now would make it, to look through. */
  const previewDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { project } = yield* scope(projectId);
    const { app, collections, version } = yield* readDraft(projectId, draftId);
    const { site, drawn } = yield* drawnSites.drawSite(
      project,
      app.id,
      yield* readPages(draftId),
      yield* readDrafted(draftId, app.id),
    );
    const images = yield* sitePages.libraryImages(
      projectId,
      shownImages(drawn),
      draftId,
    );

    return {
      name: app.name,
      agent: findApprovedAgent(app.agentId)?.name ?? app.agentId,
      expiresAt: app.expiresAt.toISOString(),
      version,
      pages: site.pages.map(({ id, name, slug }) => ({ id, name, slug })),
      collections: collections.map(({ name }) => name),
      redirects: (yield* draftRedirects.readRedirects(draftId)).redirects
        .length,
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
    yield* store.requirePerson;
    const { actor, audit, authorized } = yield* scope(projectId);
    const draft = yield* readDraft(projectId, draftId);
    const { app } = draft;

    if (draft.version !== version) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    const pages = yield* readPages(draftId);
    const drafted = yield* readDrafted(draftId, app.id);
    const now = Date.now();
    const data = yield* draftData.acceptance(
      projectId,
      draftId,
      drafted,
      new Date(now),
      actor.id,
    );
    const images = yield* draftImages.acceptance(projectId, draftId, {
      count: draft.images.length,
      now: new Date(now),
      actorId: actor.id,
    });
    const valid = yield* checkPages(
      projectId,
      app.id,
      [...pages, ...drafted.components.map(asPage)],
      pages,
      drafted,
    );
    const saved = yield* projectComponents(projectId);
    const revisions = JSON.stringify(
      draft.changes.map(({ id, revision }) => ({ id, revision })),
    );
    const unchanged = sql`coalesce((SELECT revision FROM project_components WHERE application_id = ${projectId}), 0) = ${saved.revision} AND (SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId}) = ${draft.changes.length} AND NOT EXISTS (SELECT 1 FROM json_each(${revisions}) seen WHERE NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND resource_id = json_extract(seen.value, '$.id') AND revision = json_extract(seen.value, '$.revision')))`;
    const page = (field: string) =>
      sql<string>`json_extract(${draftChanges.document}, ${`$.${field}`})`;
    const ofPages = and(
      eq(draftChanges.draftId, draftId),
      eq(draftChanges.kind, 'page'),
    );
    // Copied inside the database, however many pages there are.
    const [, records] = yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openDrafts(actor.id, projectId)}) AND ${unchanged} AND ${valid} AND ${data.guard} AND ${images.guard}`,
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
        ...data.statements,
        ...images.statements,
        ...draftRedirects.acceptance(
          draftId,
          app.id,
          draft.redirects,
          new Date(now),
        ),
        ...(drafted.components.length > 0
          ? writeComponents(db, {
              projectId,
              revision: saved.revision + 1,
              components: yield* parseInput(componentsDocument, {
                version: componentsDocumentVersion,
                components: joinedComponents(
                  saved.components.components,
                  drafted.components,
                ),
              }),
              actorId: actor.id,
              updatedAt: new Date(now),
            })
          : []),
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
    yield* store.requirePerson;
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
    addComponent,
    changeComponent,
    removeComponent,
    readContents,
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
