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
  type Component,
  component,
  componentKey,
  componentsDocument,
  componentsDocumentVersion,
  createPageDocument,
  editPage,
  freeName,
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
import { savedComponents, writeComponents } from './saved-components';
import { SitePages, shownImages, siteFiles } from './site-pages';
import { Themes } from './themes';

/** How many pages an app has while it is a draft. */
const maximumPages = 20;
/** How many components of its own an app has while it is a draft. */
const maximumComponents = 30;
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
/** It is offered only in the draft's app, so its scope is not kept. */
const componentChange = component.omit({ id: true, scope: true });

type DraftPage = z.infer<typeof pageChange> & { id: string; revision: number };
type PageInput = {
  name?: string | undefined;
  /** Empty for the address its name gives it. */
  slug?: string | undefined;
  title?: string | undefined;
  description?: string | undefined;
  edits?: readonly PageEdit[] | undefined;
};

type DraftComponent = Component & { revision: number };
type ComponentInput = {
  name?: string | undefined;
  /** All of its props, checked with the rest of the component. */
  props?: readonly unknown[] | undefined;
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
function asPage({ id, design }: Component) {
  return { id, document: design };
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
 * New apps that agents build for one person to look at. An app, its pages and
 * its components have the IDs they will be saved with, so links between them already work.
 * Until the person accepts it, nothing in the project knows of it.
 */
const makeAppDrafts = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query, commit } = database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const themes = yield* Themes;
  const icons = yield* Icons;
  const sitePages = yield* SitePages;
  const drawnSites = yield* DrawnSites;
  const pagesService = yield* Pages;
  const { BETTER_AUTH_URL } = yield* Config;
  const { origin } = new URL(BETTER_AUTH_URL);

  // The project's own, without checking who asks.
  const projectComponents = (projectId: string) =>
    savedComponents(projectId).pipe(Effect.provideService(Database, database));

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

  /** What a draft holds, without the documents themselves. */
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
      components: changes.filter(({ kind }) => kind === 'component'),
      version: versionOf(changes),
    };
  });

  /** The draft's documents of a kind in the order they were made, or one. */
  function readDocuments(
    draftId: string,
    kind: 'page' | 'component',
    resourceId?: string,
  ) {
    return query(() =>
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
            eq(draftChanges.kind, kind),
            resourceId ? eq(draftChanges.resourceId, resourceId) : undefined,
          ),
        )
        .orderBy(asc(sql`rowid`)),
    );
  }

  const readPages = Effect.fnUntraced(function* (
    draftId: string,
    pageId?: string,
  ) {
    const rows = yield* readDocuments(draftId, 'page', pageId);

    return yield* Effect.forEach(rows, ({ id, revision, document }) =>
      parseInput(pageChange, JSON.parse(document)).pipe(
        Effect.map((page): DraftPage => ({ ...page, id, revision })),
      ),
    );
  });

  const readComponents = Effect.fnUntraced(function* (
    draftId: string,
    partId: string,
  ) {
    const rows = yield* readDocuments(draftId, 'component');

    return yield* Effect.forEach(rows, ({ id, revision, document }) =>
      parseInput(componentChange, JSON.parse(document)).pipe(
        Effect.map(
          (item): DraftComponent => ({
            ...item,
            id,
            revision,
            scope: { apps: [partId] },
          }),
        ),
      ),
    );
  });

  /**
   * Whether pages and designs of the draft can be saved in the project as it
   * is now, with links to its `linked` pages and copies of what is `drafted`.
   */
  const checkPages = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    pages: readonly { id: string; document: PageDocument }[],
    linked: readonly { id: string }[],
    drafted: readonly Component[],
  ) {
    const { guard, expanded } = yield* pagesService.checkContents(
      projectId,
      partId,
      pages,
      drafted,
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

  function storedComponent({ name, props, design }: DraftComponent) {
    return JSON.stringify({ name, props, design });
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
        components: rows
          .filter((row) => row.draftId === draftId && row.kind === 'component')
          .map((item) => ({ id: item.id, name: item.name })),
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
        yield* checkPages(
          projectId,
          app.id,
          [page],
          [...pages, page],
          yield* readComponents(draftId, app.id),
        );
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
        yield* checkPages(
          projectId,
          app.id,
          [page],
          pages,
          yield* readComponents(draftId, app.id),
        );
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

  /** Takes a page or a component out, unless something else still needs it. */
  const removeChange = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    kind: 'page' | 'component',
    resourceId: string,
  ) {
    yield* requireAgent;
    yield* scope(projectId);

    yield* retried(
      Effect.gen(function* () {
        const draft = yield* readDraft(projectId, draftId);
        const alike = kind === 'page' ? draft.pages : draft.components;

        if (!alike.some(({ id }) => id === resourceId)) {
          return yield* Effect.fail(new AppDraftError({ reason: kind }));
        }

        if (kind === 'page' && alike.length === 1) {
          return yield* Effect.fail(new AppDraftError({ reason: 'last' }));
        }

        const own = and(
          eq(draftChanges.draftId, draftId),
          eq(draftChanges.kind, kind),
          eq(draftChanges.resourceId, resourceId),
        );
        const using = sql`${draftChanges.draftId} = ${draftId} AND ${draftChanges.resourceId} <> ${resourceId} AND instr(${draftChanges.document}, ${resourceId}) > 0`;
        const users = yield* query(() =>
          db
            .select({
              name: sql<string>`json_extract(${draftChanges.document}, '$.name')`,
            })
            .from(draftChanges)
            .where(using)
            .orderBy(asc(sql`rowid`)),
        );

        if (users.length > 0) {
          const names = users.map(({ name }) => name).join(', ');

          return yield* Effect.fail(
            new PageEditError({
              problem:
                kind === 'page'
                  ? `Others link to this page. Change their links first: ${names}.`
                  : `Others have copies of this component. Remove those first: ${names}.`,
            }),
          );
        }

        yield* writeDraft(
          projectId,
          draftId,
          sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${using}) AND (${kind} <> 'page' OR (SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'page') > 1)`,
          [db.delete(draftChanges).where(own)],
        );
      }),
    );
  });

  function removePage(projectId: string, draftId: string, pageId: string) {
    return removeChange(projectId, draftId, 'page', pageId);
  }

  function removeComponent(
    projectId: string,
    draftId: string,
    componentId: string,
  ) {
    return removeChange(projectId, draftId, 'component', componentId);
  }

  /** A component with its changes, once it can be saved in the project. */
  const checkedComponent = Effect.fnUntraced(function* (
    projectId: string,
    { app, pages }: { app: { id: string }; pages: readonly { id: string }[] },
    saved: DraftComponent,
    input: ComponentInput,
    drafted: readonly DraftComponent[],
  ) {
    const others = drafted
      .filter(({ id }) => id !== saved.id)
      .map(({ revision: _, ...item }): Component => item);
    const { components } = yield* projectComponents(projectId);
    const item = yield* changedComponent(saved, input, [
      ...components.components,
      ...others,
    ]);
    yield* checkPages(projectId, app.id, [asPage(item)], pages, [
      ...others,
      item,
    ]);

    return item;
  });

  const addComponent = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: ComponentInput & { name: string },
  ) {
    yield* requireAgent;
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
          yield* readComponents(draftId, draft.app.id),
        );
        yield* writeDraft(
          projectId,
          draftId,
          sql`(SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'component') < ${maximumComponents}`,
          [
            db.insert(draftChanges).values({
              draftId,
              kind: 'component',
              resourceId: id,
              revision: 1,
              document: storedComponent(item),
            }),
          ],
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
    yield* requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const draft = yield* readDraft(projectId, draftId);
        const drafted = yield* readComponents(draftId, draft.app.id);
        const saved = drafted.find(({ id }) => id === componentId);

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
        const revision = saved.revision + 1;
        const own = and(
          eq(draftChanges.draftId, draftId),
          eq(draftChanges.kind, 'component'),
          eq(draftChanges.resourceId, componentId),
        );
        yield* writeDraft(
          projectId,
          draftId,
          sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE ${own} AND revision = ${saved.revision})`,
          [
            db
              .update(draftChanges)
              .set({ revision, document: storedComponent(item) })
              .where(own),
          ],
        );

        return { ...item, revision };
      }),
    );
  });

  /** The draft's own components, for what an agent reads and looks at. */
  const readDraftComponents = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    yield* scope(projectId);
    const { app } = yield* readDraft(projectId, draftId);

    return yield* readComponents(draftId, app.id);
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
      components: yield* readComponents(draftId, app.id),
    };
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
      yield* readComponents(draftId, app.id),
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
    const drafted = yield* readComponents(draftId, app.id);
    const valid = yield* checkPages(
      projectId,
      app.id,
      [...pages, ...drafted.map(asPage)],
      pages,
      drafted,
    );
    const saved = yield* projectComponents(projectId);
    const changes = [app, ...pages, ...drafted];
    const revisions = JSON.stringify(
      changes.map(({ id, revision }) => ({ id, revision })),
    );
    const unchanged = sql`coalesce((SELECT revision FROM project_components WHERE application_id = ${projectId}), 0) = ${saved.revision} AND (SELECT count(*) FROM ${draftChanges} WHERE draft_id = ${draftId}) = ${changes.length} AND NOT EXISTS (SELECT 1 FROM json_each(${revisions}) seen WHERE NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND resource_id = json_extract(seen.value, '$.id') AND revision = json_extract(seen.value, '$.revision')))`;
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
        ...(drafted.length > 0
          ? writeComponents(db, {
              projectId,
              revision: saved.revision + 1,
              components: yield* parseInput(componentsDocument, {
                version: componentsDocumentVersion,
                components: joinedComponents(
                  saved.components.components,
                  drafted,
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
    addComponent,
    changeComponent,
    removeComponent,
    readComponents: readDraftComponents,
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
