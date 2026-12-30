import { draftChanges, drafts, projectPages } from '@texivora/database/schema';
import {
  AccessDeniedError,
  AppDraftError,
  type Component,
  componentReaches,
  componentsDocument,
  componentsDocumentVersion,
  createPageDocument,
  editPage,
  expandCopies,
  InvalidPageLinkError,
  iconKey,
  itemPageAddress,
  missingTokens,
  nodeActions,
  PageDataBrokenError,
  type PageDocument,
  type PageEdit,
  PageEditError,
  type PageSettings,
  PageSlugTakenError,
  pageAddressSlug,
  pageAssetIds,
  pageDataVariables,
  pageIcons,
  pageRoleOf,
  partName,
  usedFonts,
  usedPluginActions,
  variableReaches,
  withoutHidden,
} from '@texivora/kernel';
import { and, asc, desc, eq, notInArray, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { findApprovedAgent } from '../agents/approved';
import { Config } from '../config/config';
import { type Applying, readAgentAccess } from './agent-access';
import { Checkpoint } from './checkpoint';
import { closeDraft } from './closed-drafts';
import { Database } from './database';
import { DraftActions, isOutdated } from './draft-actions';
import { componentVersion, joinedComponents } from './draft-components';
import { type AcceptedContents, DraftData } from './draft-data';
import { DraftImages } from './draft-images';
import { noItemEdits } from './draft-items';
import { withoutRemoved } from './draft-overlay';
import { addPages, addRevisions } from './draft-pages';
import {
  type Drafted,
  draftChangedAt,
  draftExpiry,
  draftedAppName,
  insertDraft,
  openAppDrafts,
} from './draft-records';
import { DraftRedirects } from './draft-redirects';
import {
  countChange,
  type Draft,
  type DraftComponent,
  type DraftContents,
  type DraftKind,
  type DraftPage,
  DraftStore,
  draftUnchanged,
  refuse,
  requireKept,
  roomInDraft,
  savedSince,
  seesChange,
} from './draft-store';
import { DrawnSites, homeOf } from './drawn-sites';
import { Fonts } from './fonts';
import { readHidden, wholePage } from './hidden-content';
import { Icons } from './icons';
import { parseInput } from './input';
import { checkedSettings, settingImages, withSettings } from './page-settings';
import { Pages } from './pages';
import { insertApp } from './parts';
import { PluginActions } from './plugin-actions';
import { savedComponents, writeComponents } from './saved-components';
import { SiteData } from './site-data';
import { pageFiles, SitePages, shownImages, siteFiles } from './site-pages';
import { Themes } from './themes';
import { Variables } from './variables';

/** How many pages an app has while it is a draft. */
export const maximumPages = 20;
/** How many components of its own an app has while it is a draft. */
const maximumComponents = 30;

const appChange = z.strictObject({ name: partName });

/** What a draft changes about an app itself, as people know it. */
export const settingNames = { name: 'Name', redirects: 'Redirects' };

function isSetting(kind: string) {
  return kind in settingNames;
}

type PageInput = {
  name?: string | undefined;
  /** Empty for the address its name gives it. */
  slug?: string | undefined;
  /** What to change of what plugins keep about it. */
  settings?: PageSettings | undefined;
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
  { edits, itemsOf, settings, ...details }: PageInput,
) {
  const edited = editPage(page.document, edits ?? []);

  if (!edited.success) {
    return Effect.fail(new PageEditError({ problem: edited.problem }));
  }

  if (page.document.role && (details.slug || itemsOf)) {
    return Effect.fail(
      new PageEditError({
        problem:
          'This page shows when something goes wrong, so it has no address and no items.',
      }),
    );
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
    document: withSettings(
      collection ? { ...single, itemsOf: collection } : single,
      settings,
    ),
  });
}

/** A component with what is new about it, beside the others a page can use. */
function changedComponent(
  { revision, base, ...item }: DraftComponent,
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

  return Effect.succeed({ ...changed, revision, base });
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
export function asPage({ id, name, design }: Component) {
  return { id, name, document: design };
}

/** The pages a design links to. */
function linkedIds({ nodes }: Pick<PageDocument, 'nodes'>) {
  return nodes
    .flatMap(nodeActions)
    .flatMap((action) => (action.type === 'navigate' ? [action.pageId] : []));
}

/**
 * What agents draft for one person to look at: new apps, and changes to those
 * that are there. Until the person accepts it, nothing in the project knows
 * of it.
 */
const makeAppDrafts = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const { db, query, commit } = database;
  const store = yield* DraftStore;
  const { scope, readDraft, readPages, readDrafted, retried } = store;
  const draftData = yield* DraftData;
  const draftImages = yield* DraftImages;
  const draftActions = yield* DraftActions;
  const draftRedirects = yield* DraftRedirects;
  const themes = yield* Themes;
  const fonts = yield* Fonts;
  const icons = yield* Icons;
  const pluginActions = yield* PluginActions;
  const sitePages = yield* SitePages;
  const siteData = yield* SiteData;
  const drawnSites = yield* DrawnSites;
  const pagesService = yield* Pages;
  const variablesService = yield* Variables;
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
    pages: readonly {
      id: string;
      name: string;
      document: PageDocument;
      /** What the project has now. That stays, even if it is out of reach. */
      previous?: PageDocument | undefined;
    }[],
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
    const actions = yield* pluginActions.readActions(projectId, [shown]);
    const families = yield* fonts.missing(projectId, shown);
    const assets = [
      ...pageAssetIds(shown),
      ...pages.flatMap(({ document }) => settingImages(document)),
    ];
    const library =
      assets.length > 0
        ? yield* sitePages.libraryImages(projectId, assets, drafted.draftId)
        : [];
    const problems = [
      {
        text: 'The theme has no such token',
        ids: expanded.flatMap((document) => missingTokens(document, theme)),
      },
      { text: 'The project has no such font', ids: families },
      {
        text: 'No installed icon pack has this icon',
        ids: used.map(iconKey).filter((key) => !drawings.icons.has(key)),
      },
      {
        text: 'No installed plugin has this action',
        ids: usedPluginActions(shown).filter((key) => !actions.has(key)),
      },
      {
        text: 'Neither the library nor the draft has an image with this ID',
        ids: assets.filter(
          (id) =>
            !withoutRemoved(library, drafted.removed).some(
              (asset) => asset.id === id && !asset.deletedAt,
            ),
        ),
      },
      {
        text: 'The app has no page with this ID to link to',
        ids: linkedIds(shown).filter(
          (target) => !linked.some(({ id }) => id === target),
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

  /** Whether no other page has the address, with the draft's changes. */
  function slugFree(draftId: string, pageId: string, slug: string | null) {
    const changed = sql`SELECT resource_id FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind IN ('page', 'removal')`;
    const app = sql`SELECT resource_id FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'edits'`;

    return slug === null
      ? sql`TRUE`
      : sql`NOT EXISTS (SELECT 1 FROM ${projectPages} WHERE part_id IN (${app}) AND slug = ${slug} AND deleted_at IS NULL AND id <> ${pageId} AND id NOT IN (${changed})) AND NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page' AND resource_id <> ${pageId} AND json_extract(document, '$.slug') = ${slug})`;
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

  function storedComponent({ name, props, design, base }: DraftComponent) {
    return { name, props, design, base };
  }

  /** The pages that others can link to, with those the app has already. */
  const linkedPages = Effect.fnUntraced(function* (
    projectId: string,
    { app, edits, pages, removed }: Draft,
  ) {
    if (!edits) {
      return pages;
    }

    const saved = yield* pagesService.listLinkable(projectId, app.id).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        () => Effect.fail(new AppDraftError({ reason: 'app' })),
      ),
    );

    return [
      ...withoutRemoved(saved, removed),
      ...pages.filter(({ isNew }) => isNew),
    ];
  });

  const hiddenFor = (projectId: string) =>
    readHidden(projectId).pipe(Effect.provideService(Checkpoint, checkpoint));

  /** A page the draft does not change yet, all of it as the app has it now. */
  const savedPage = Effect.fnUntraced(function* (
    projectId: string,
    { app, edits }: Draft,
    pageId: string,
  ) {
    const page = edits
      ? yield* pagesService.readWhole(projectId, app.id, pageId).pipe(
          Effect.catchIf(
            (error) => error instanceof AccessDeniedError,
            () => Effect.succeed(undefined),
          ),
        )
      : undefined;

    if (!page) {
      return yield* Effect.fail(new AppDraftError({ reason: 'page' }));
    }

    const { name, slug, document, revision } = page;

    return {
      id: pageId,
      name,
      slug,
      document,
      revision,
      base: revision,
    } satisfies DraftPage;
  });

  /** The person's open drafts in the project, the newest first. */
  const listDrafts = Effect.fnUntraced(function* (projectId: string) {
    const { actor } = yield* scope(projectId);
    const hidden = yield* hiddenFor(projectId);
    const rows = yield* query(() =>
      db
        .select({
          draftId: drafts.id,
          agentId: drafts.agentId,
          expiresAt: drafts.expiresAt,
          kind: draftChanges.kind,
          id: draftChanges.resourceId,
          appName: draftedAppName,
          // An item has an address instead of a name.
          name: sql<string>`coalesce(${draftChanges.document} ->> '$.name', ${draftChanges.document} ->> '$.slug')`,
          isNew:
            sql<boolean>`json_extract(${draftChanges.document}, '$.base') IS NULL`.mapWith(
              Boolean,
            ),
          /** What a deletion is of. */
          of: sql<string | null>`${draftChanges.document} ->> '$.kind'`,
        })
        .from(drafts)
        .innerJoin(draftChanges, eq(draftChanges.draftId, drafts.id))
        .where(and(openAppDrafts(actor.id, projectId), seesChange(hidden)))
        .orderBy(
          desc(drafts.createdAt),
          desc(sql`${drafts}.rowid`),
          asc(sql`${draftChanges}.rowid`),
        ),
    );

    function ofKind(draftId: string, kind: DraftKind) {
      return rows
        .filter((row) => row.draftId === draftId && row.kind === kind)
        .map(({ id, name, isNew }) => ({ id, name, isNew }));
    }

    return rows
      .filter(({ kind }) => kind === 'app' || kind === 'edits')
      .map(({ draftId, agentId, expiresAt, kind, id, appName }) => ({
        id: draftId,
        name: appName ?? '',
        /** The app it changes, unless it is a new one. */
        appId: kind === 'edits' ? id : undefined,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        expiresAt: expiresAt.toISOString(),
        pages: ofKind(draftId, 'page'),
        components: ofKind(draftId, 'component'),
        collections: ofKind(draftId, 'collection'),
        items: ofKind(draftId, 'item'),
        variables: ofKind(draftId, 'variable'),
        /** What plugins do once the person accepts it. */
        actions: ofKind(draftId, 'action'),
        /** What it changes about an app that is there, besides its pages. */
        settings:
          kind === 'edits'
            ? rows
                .filter((row) => row.draftId === draftId && isSetting(row.kind))
                .map((row) => ({
                  id: row.id,
                  name: settingNames[row.kind as keyof typeof settingNames],
                }))
            : [],
        /** What the project has that it deletes. */
        removed: rows
          .filter((row) => row.draftId === draftId && row.kind === 'removal')
          .map((row) => ({ id: row.id, name: row.name, kind: row.of })),
      }));
  });

  /** Starts a Web app with an empty Home page. */
  const startDraft = Effect.fnUntraced(function* (
    projectId: string,
    name: string,
  ) {
    const agent = yield* store.requireAgent;
    const { actor, audit, authorized } = yield* scope(
      projectId,
      'workspace.manageProject',
    );
    const app = yield* parseInput(appChange, { name });
    const id = crypto.randomUUID();
    const appId = crypto.randomUUID();
    const pageId = crypto.randomUUID();
    const now = new Date();

    yield* commit(authorized, [
      ...insertDraft(
        db,
        { id, projectId, ownerId: actor.id, agentId: agent.id, now },
        [
          {
            kind: 'app',
            resourceId: appId,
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
              document: createPageDocument(),
            }),
          },
        ],
      ),
      audit('app_draft.started'),
    ]);

    return {
      draftId: id,
      /** What the app will have as its ID once it is there. */
      appId,
      homePageId: pageId,
      access: yield* readAgentAccess(projectId).pipe(
        Effect.provideService(Database, database),
      ),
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
        const draft = yield* readDraft(projectId, draftId);
        const { app, pages } = draft;

        if (pages.length >= maximumPages) {
          return yield* Effect.fail(new AppDraftError({ reason: 'limit' }));
        }

        const added = yield* changedPage(
          {
            id: pageId,
            revision: 1,
            name: input.name,
            slug: null,
            document: createPageDocument(),
          },
          input,
        );
        const page = {
          ...added,
          document: yield* checkedSettings(added.document),
        };
        yield* checkPages(
          projectId,
          app.id,
          [page],
          [...(yield* linkedPages(projectId, draft)), page],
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

  /**
   * Changes a page's details, and makes edits to what is on it. The first
   * change to a page the app has already takes it into the draft.
   */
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
        const draft = yield* readDraft(projectId, draftId);
        const { app, pages } = draft;
        const [drafted] = yield* readPages(draftId, pageId);
        yield* requireKept(draft, pageId);

        if (!drafted && pages.length >= maximumPages) {
          return yield* Effect.fail(new AppDraftError({ reason: 'limit' }));
        }

        const saved = drafted ?? (yield* savedPage(projectId, draft, pageId));
        const hidden = (yield* hiddenFor(projectId)).elementsOf(pageId);
        const seen = yield* changedPage(
          { ...saved, document: withoutHidden(saved.document, hidden) },
          input,
        );
        const page = {
          ...seen,
          document: yield* checkedSettings(
            yield* wholePage(saved.document, seen.document, hidden),
            saved.document,
          ),
        };
        yield* checkPages(
          projectId,
          app.id,
          [{ ...page, previous: saved.document }],
          yield* linkedPages(projectId, draft),
          yield* readDrafted(draftId, app.id),
        );
        yield* requireSlug(draftId, pageId, page.slug);

        if (!drafted) {
          yield* store.insertChange(
            projectId,
            draftId,
            { kind: 'page', id: pageId, document: storedPage(page) },
            sql`${roomInDraft(draftId, 'page', maximumPages)} AND ${slugFree(draftId, pageId, page.slug)}`,
          );

          return { ...seen, revision: 1 };
        }

        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'page',
          saved,
          storedPage(page),
          slugFree(draftId, pageId, page.slug),
        );

        return { ...seen, revision };
      }),
    );
  });

  /**
   * Whether what changed also works in the other apps that offer a component,
   * by itself or inside one of theirs. Those have neither this app's pages nor
   * its variables.
   */
  const checkElsewhere = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    saved: readonly Component[],
    drafted: DraftContents,
  ) {
    const components = joinedComponents(
      saved,
      drafted.components,
      drafted.removed,
    );
    const { variables } = yield* variablesService.currentVariables(
      projectId,
      drafted,
    );

    for (const before of withoutRemoved(saved, drafted.removed)) {
      const others = before.scope.apps.filter((app) => app !== partId);
      const after = components.find(({ id }) => id === before.id)!;

      if (others.length === 0) {
        continue;
      }

      // With what the components inside it use.
      const old = expandCopies(before.design, saved);
      const current = expandCopies(after.design, components);
      const links = linkedIds(current).filter(
        (id) => !linkedIds(old).includes(id),
      );
      const values = pageDataVariables(current).filter(
        (id) => !pageDataVariables(old).includes(id),
      );
      const missing = variables.variables.find(
        (item) =>
          values.includes(item.id) &&
          !others.every((app) =>
            variableReaches(item, { id: before.id, partId: app }),
          ),
      );

      if (links.length > 0 || missing) {
        return yield* Effect.fail(
          new PageEditError({
            problem: `${before.name} is offered in other apps too, which do not have ${missing ? `the variable ${missing.name}` : 'the page it would link to'}. Give it a prop for that, which each copy fills in.`,
          }),
        );
      }
    }
  });

  /** A component with its changes, once it can be saved in the project. */
  const checkedComponent = Effect.fnUntraced(function* (
    projectId: string,
    draft: Draft,
    saved: DraftComponent,
    input: ComponentInput,
    drafted: DraftContents,
  ) {
    const partId = draft.app.id;
    const { components } = yield* projectComponents(projectId);
    const before = components.components.find(({ id }) => id === saved.id);

    // Deleted since the agent changed it, which is final.
    if (saved.base !== undefined && !before) {
      return yield* Effect.fail(new AppDraftError({ reason: 'component' }));
    }

    const others = drafted.components.filter(({ id }) => id !== saved.id);
    const item = yield* changedComponent(
      { ...saved, scope: before?.scope ?? saved.scope },
      input,
      joinedComponents(
        components.components.filter(({ id }) => id !== saved.id),
        others,
        drafted.removed,
      ),
    );

    yield* checkElsewhere(projectId, partId, components.components, {
      ...drafted,
      components: [...others, item],
    });

    yield* checkPages(
      projectId,
      partId,
      [{ ...asPage(item), previous: before?.design }],
      yield* linkedPages(projectId, draft),
      { ...drafted, components: [...others, item] },
    );

    return item;
  });

  /** A component the draft does not change yet, as the project has it now. */
  const savedComponent = Effect.fnUntraced(function* (
    projectId: string,
    draft: Draft,
    componentId: string,
  ) {
    yield* requireKept(draft, componentId);
    const { app, edits } = draft;
    const { components } = yield* projectComponents(projectId);
    const item = components.components.find(({ id }) => id === componentId);

    if (!edits || !item || !componentReaches(item, app.id)) {
      return yield* Effect.fail(new AppDraftError({ reason: 'component' }));
    }

    return {
      ...item,
      revision: 0,
      base: componentVersion(item),
    } satisfies DraftComponent;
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

  /**
   * Changes a component, and with it every copy of it. The first change to one
   * the project has already takes it into the draft.
   */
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
        const own = drafted.components.find(({ id }) => id === componentId);

        if (!own && draft.components.length >= maximumComponents) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'components' }),
          );
        }

        const saved =
          own ?? (yield* savedComponent(projectId, draft, componentId));
        const item = yield* checkedComponent(
          projectId,
          draft,
          saved,
          input,
          drafted,
        );

        if (!own) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'component',
              id: componentId,
              document: storedComponent(item),
            },
            roomInDraft(draftId, 'component', maximumComponents),
          );

          return { ...item, revision: 1 };
        }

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
    const draft = yield* readDraft(projectId, draftId);
    yield* requireKept(draft, pageId);
    const [drafted] = yield* readPages(draftId, pageId);
    const page = drafted ?? (yield* savedPage(projectId, draft, pageId));

    return {
      ...page,
      document: withoutHidden(
        page.document,
        (yield* hiddenFor(projectId)).elementsOf(pageId),
      ),
      partId: draft.app.id,
      drafted: yield* readDrafted(draftId, draft.app.id),
    };
  });

  /** The app's site as publishing it now would make it, to look through. */
  const previewDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const { project } = yield* scope(projectId);
    const { app, edits, version, ...draft } = yield* readDraft(
      projectId,
      draftId,
    );

    // It has no app of its own to show.
    if (edits) {
      return yield* Effect.fail(new AppDraftError({ reason: 'missing' }));
    }

    const pages = yield* readPages(draftId);
    const homeId = homeOf(pages, app.id);
    const { site, drawn } = yield* drawnSites.drawSite(
      project,
      app.id,
      pages,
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
      updatedAt: draftChangedAt(app.expiresAt).getTime(),
      version,
      pages: site.pages.map(({ id, name, slug }) => ({
        id,
        name,
        slug,
        /**
         * Where the site shows it, for each item if it is made for them. It
         * is nowhere while there is none.
         */
        files: pageFiles(site, drawn, id).map(({ name, file }) => ({
          name,
          file,
        })),
        /** The page the app opens with, which it cannot do without. */
        isHome: id === homeId,
      })),
      /** What the pages share, which comes with the first of them. */
      added: {
        components: draft.components.map(({ name }) => name),
        collections: draft.collections.map(({ name }) => name),
        variables: draft.variables.map(({ name }) => name),
        images: draft.images.map(({ name }) => name),
      },
      /** What plugins do once the app is there, with what they are given. */
      actions: yield* draftActions.describe(
        projectId,
        { app, images: draft.images },
        yield* draftActions.read(projectId, draftId),
      ),
      /** How many it has, which wait until no page is left out. */
      redirects: (yield* draftRedirects.readRedirects(draftId)).redirects
        .length,
      files: siteFiles(site, drawn, images),
    };
  });

  /**
   * What accepting a draft adds besides its pages: its content, images and
   * components, once `pages` can be saved with them. The guard holds while
   * the draft and what it depends on are as they were read.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    draft: Draft,
    drafted: AcceptedContents,
    pages: Parameters<typeof checkPages>[2],
    linked: readonly { id: string }[],
    { now, actorId }: { now: Date; actorId: string },
  ) {
    const { id: draftId, app } = draft;
    const data = yield* draftData.acceptance(
      projectId,
      draftId,
      drafted,
      now,
      actorId,
    );
    const images = yield* draftImages.acceptance(projectId, draftId, {
      count: draft.images.length,
      now,
      actorId,
    });
    const saved = yield* projectComponents(projectId);
    const { components } = saved.components;
    const valid = yield* checkPages(
      projectId,
      app.id,
      [
        ...pages,
        ...drafted.components.map((item) => ({
          ...asPage(item),
          previous: components.find(({ id }) => id === item.id)?.design,
        })),
      ],
      linked,
      drafted,
    );

    return {
      guard: sql`coalesce((SELECT revision FROM project_components WHERE application_id = ${projectId}), 0) = ${saved.revision} AND ${draftUnchanged(draft)} AND ${valid} AND ${data.guard} AND ${images.guard}`,
      statements: [
        ...data.statements,
        ...images.statements,
        ...(drafted.components.length > 0 ||
        drafted.removed.some(({ kind }) => kind === 'component')
          ? writeComponents(db, {
              projectId,
              revision: saved.revision + 1,
              components: yield* parseInput(componentsDocument, {
                version: componentsDocumentVersion,
                components: joinedComponents(
                  components,
                  drafted.components,
                  drafted.removed,
                ),
              }),
              actorId,
              updatedAt: now,
            })
          : []),
      ],
    };
  });

  /**
   * Refuses pages and components that link to a new page that is left out, and
   * items of the draft that do, unless they are `left` out themselves.
   */
  const requireLinks = Effect.fnUntraced(function* (
    draftId: string,
    accepted: readonly { name: string; document: PageDocument }[],
    leftOut: readonly { id: string; name: string }[],
    left: readonly string[],
  ) {
    function isLeft(pageId: string) {
      return leftOut.some(({ id }) => id === pageId);
    }

    function refuseLink(from: string, { name }: { name: string }) {
      return Effect.fail(
        new PageEditError({
          problem: `${from} links to ${name}, which is new and left out. Accept ${name} too.`,
        }),
      );
    }

    if (leftOut.length === 0) {
      return;
    }

    for (const { name, document } of accepted) {
      const link = document.nodes
        .flatMap(nodeActions)
        .find((action) => action.type === 'navigate' && isLeft(action.pageId));

      if (link?.type === 'navigate') {
        return yield* refuseLink(
          name,
          leftOut.find(({ id }) => id === link.pageId)!,
        );
      }
    }

    const items = (yield* store.readDocuments(draftId, ['item'])).filter(
      ({ id }) => !left.includes(id),
    );
    const target = leftOut.find(({ id }) =>
      items.some(({ document }) => document.includes(id)),
    );

    if (target) {
      return yield* refuseLink('An item', target);
    }
  });

  /**
   * Adds the app to the project if the draft still is what the person looked
   * at. Pages can be `left` out, though not its home page. They stay in the
   * draft, as changes to the app that is there then, and so do redirects,
   * which could lead to them. Plugins do their part once the app is there. It
   * publishes nothing.
   */
  const accept = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    {
      version,
      left = [],
      applying,
    }: {
      version?: string;
      left?: readonly string[] | undefined;
      /** That an agent saves it, for the person it works for. */
      applying?: Applying;
    },
  ) {
    const { actor, audit, closing, authorized } = yield* scope(
      projectId,
      'workspace.manageProject',
    );
    const draft = yield* readDraft(projectId, draftId);
    const { app } = draft;

    if (draft.edits || (version ?? draft.version) !== draft.version) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    const all = yield* readPages(draftId);
    const pages = all.filter(({ id }) => !left.includes(id));
    const leftOut = all.filter(({ id }) => left.includes(id));

    if (leftOut.length < new Set(left).size) {
      return yield* Effect.fail(new AppDraftError({ reason: 'changed' }));
    }

    const homeId = homeOf(all, app.id);
    const home = leftOut.find(({ id }) => id === homeId);

    if (home) {
      return yield* refuse(
        `${home.name} is the page that an app opens with. Accept it too.`,
      );
    }

    const drafted = yield* readDrafted(draftId, app.id);
    yield* requireLinks(
      draftId,
      [...pages, ...drafted.components.map(asPage)],
      leftOut,
      [],
    );
    const actions = yield* draftActions.read(projectId, draftId);
    // An agent does not replace what someone saved with a plugin since.
    const waiting = applying ? actions.filter(isOutdated) : [];
    const chosen = actions.filter((action) => !waiting.includes(action));
    const now = new Date();
    const contents = yield* acceptance(
      projectId,
      draft,
      { ...drafted, items: noItemEdits, left },
      pages,
      pages,
      { now, actorId: actor.id },
    );
    const accepted = {
      draftId,
      projectId,
      partId: app.id,
      pageIds: pages.map(({ id }) => id),
      actorId: actor.id,
      now,
    };
    const closed = closing(draftId, 'accepted', now);
    const staying = JSON.stringify([
      ...left,
      ...actions.map(({ id }) => id),
      ...(leftOut.length > 0 && draft.redirects ? [draft.redirects.id] : []),
    ]);
    const [, records] = yield* commit(
      sql`${authorized} AND ${applying?.allowed ?? sql`TRUE`} AND EXISTS (SELECT 1 FROM ${drafts} WHERE id = ${draftId} AND ${openAppDrafts(actor.id, projectId)}) AND ${contents.guard}`,
      [
        ...insertApp(db, {
          id: app.id,
          applicationId: projectId,
          kind: 'web',
          name: app.name,
        }),
        ...closeDraft(
          db,
          closed,
          sql`${draftChanges.resourceId} NOT IN (SELECT value FROM json_each(${staying}))`,
        ),
        addPages(db, accepted),
        addRevisions(db, accepted),
        ...contents.statements,
        ...(leftOut.length > 0
          ? []
          : draftRedirects.acceptance(draftId, app.id, draft.redirects, now)),
        ...(leftOut.length + actions.length > 0
          ? [
              countChange(db, draftId),
              db
                .update(draftChanges)
                .set({ kind: 'edits' })
                .where(
                  and(
                    eq(draftChanges.draftId, draftId),
                    eq(draftChanges.kind, 'app'),
                  ),
                ),
              db
                .delete(draftChanges)
                .where(
                  and(
                    eq(draftChanges.draftId, draftId),
                    notInArray(draftChanges.kind, [
                      'edits',
                      'action',
                      ...(leftOut.length > 0 ? ['redirects' as const] : []),
                    ]),
                    sql`${draftChanges.resourceId} NOT IN (SELECT value FROM json_each(${JSON.stringify(left)}))`,
                  ),
                ),
            ]
          : [db.delete(drafts).where(eq(drafts.id, draftId))]),
        audit('app_draft.accepted'),
        ...(applying?.record({
          kind: 'app',
          resourceId: app.id,
          name: app.name,
          parts: pages.map(({ name }) => name),
        }) ?? []),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on a change that
        // was saved since.
        () => Effect.fail(new AppDraftError({ reason: 'changed' })),
      ),
    );

    const { failed } =
      chosen.length > 0
        ? yield* draftActions.run(projectId, draft, chosen, closed, applying)
        : { failed: [] };

    return {
      ...records[0]!,
      left: leftOut.length + waiting.length + failed.length,
      /** What a plugin did not do, which stays in the draft. */
      failed: [
        ...waiting.map(({ id, name }) => ({ id, name, why: savedSince })),
        ...failed,
      ],
    };
  });

  const acceptDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    version: string,
    left?: readonly string[],
  ) {
    yield* store.requirePerson;

    return yield* accept(projectId, draftId, { version, left });
  });

  /** Lets the agent add its whole app, where the person allows that. */
  const applyDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    applying: Applying,
  ) {
    const { id, name, failed } = yield* accept(projectId, draftId, {
      applying,
    });

    return { appId: id, saved: [name], waiting: failed };
  });

  const discardDraft = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    yield* store.requirePerson;
    const { audit, closing, authorized } = yield* scope(projectId);
    yield* readDraft(projectId, draftId);
    yield* commit(authorized, [
      ...closeDraft(db, closing(draftId, 'discarded', new Date())),
      db.delete(drafts).where(eq(drafts.id, draftId)),
      audit('app_draft.discarded'),
    ]);
  });

  return {
    listDrafts,
    startDraft,
    addPage,
    changePage,
    readPage,
    addComponent,
    changeComponent,
    readContents,
    previewDraft,
    acceptance,
    acceptDraft,
    applyDraft,
    requireLinks,
    discardDraft,
  };
});

export class AppDrafts extends Context.Service<AppDrafts>()(
  '@texivora/backend/AppDrafts',
  { make: makeAppDrafts },
) {
  static layer = Layer.effect(AppDrafts, AppDrafts.make);
}
