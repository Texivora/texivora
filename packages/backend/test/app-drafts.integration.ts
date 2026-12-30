import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  closedDraftChanges,
  closedDrafts,
  collectionItems,
  draftChanges,
  drafts,
  pageRevisions,
  partTargets,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import { createPageDocument, type PageEdit } from '@texivora/kernel';
import { and, asc, eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { forgetDiscarded } from '../src/services/closed-drafts';
import {
  createAppDrafts,
  createAppEdits,
  createCollections,
  createComponents,
  createDraftCollections,
  createDraftData,
  createDraftItems,
  createDraftStore,
  createManagement,
  createProjects,
  createPublishedQueries,
  createVariables,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
  }),
);
const binding = await runtime.getD1Database('DB');
const { db } = createDatabase(binding);
const agentId = 'https://claude.ai/oauth/claude-code-client-metadata';

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.run(sql.raw(statement));
    }
  }
});

afterAll(() => runtime.dispose());

async function person() {
  const id = crypto.randomUUID();
  await db
    .insert(user)
    .values({ id, name: 'Person', email: `${id}@example.test` });

  return id;
}

/** A project, its owner, and an agent of theirs. */
async function setUp(start: 'website' | 'web-app-with-backend' = 'website') {
  const ownerId = await person();
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Workspace',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Acme', description: '', start },
  );

  return {
    ownerId,
    projectId: project.id,
    owner: createAppDrafts(db, ownerId),
    agent: createAppDrafts(db, ownerId, agentId),
    data: createDraftData(db, ownerId, agentId),
    content: createDraftCollections(db, ownerId, agentId),
    drafted: createDraftItems(db, ownerId, agentId),
    store: createDraftStore(db, ownerId, agentId),
  };
}

function text(id: string, words: string, more: object = {}): PageEdit {
  return {
    do: 'add',
    elements: [{ id, parentId: 'root', type: 'text', text: words, ...more }],
  };
}

/** What is kept of drafts that a person decided on, the oldest first. */
async function closedIn(projectId: string) {
  const closed = await db
    .select()
    .from(closedDrafts)
    .where(eq(closedDrafts.applicationId, projectId))
    .orderBy(asc(sql`rowid`));
  const changes = await db
    .select()
    .from(closedDraftChanges)
    .orderBy(asc(sql`rowid`));

  return closed.map((draft) => ({
    ...draft,
    changes: changes.filter(({ closedId }) => closedId === draft.id),
  }));
}

function appsOf(projectId: string) {
  return db
    .select({ id: projectParts.id, name: projectParts.name })
    .from(projectParts)
    .where(eq(projectParts.applicationId, projectId))
    .orderBy(asc(sql`rowid`));
}

it('adds an app that an agent built once its person accepts it', async () => {
  const { projectId, owner, agent } = await setUp();
  const before = await appsOf(projectId);
  const { draftId, homePageId } = await agent.startDraft(projectId, 'New site');
  const about = await agent.addPage(projectId, draftId, {
    name: 'About us',
    settings: { seo: { title: 'About Acme' } },
    edits: [
      text('back', 'Back', {
        action: { type: 'navigate', pageId: homePageId },
      }),
    ],
  });
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [
      text('more', 'More', { action: { type: 'navigate', pageId: about.id } }),
    ],
  });

  // Until then it is only in the draft, where it already looks as it will.
  expect(await appsOf(projectId)).toEqual(before);
  expect(await owner.listDrafts(projectId)).toMatchObject([
    { id: draftId, name: 'New site', agent: 'Claude Code' },
  ]);
  const preview = await owner.previewDraft(projectId, draftId);
  expect(
    preview.files.find(({ path }) => path === 'index.html')?.body,
  ).toContain('href="/about-us/"');

  const part = await owner.acceptDraft(projectId, draftId, preview.version);
  expect(await appsOf(projectId)).toEqual([
    ...before,
    { id: part.id, name: 'New site' },
  ]);
  expect(
    await db
      .select({
        id: projectPages.id,
        name: pageRevisions.name,
        title: sql<
          string | null
        >`${pageRevisions.document} ->> '$.settings.seo.title'`,
        document: pageRevisions.document,
      })
      .from(projectPages)
      .innerJoin(pageRevisions, eq(pageRevisions.pageId, projectPages.id))
      .where(eq(projectPages.partId, part.id))
      .orderBy(asc(projectPages.createdAt)),
  ).toEqual([
    {
      id: homePageId,
      name: 'Home',
      title: null,
      document: expect.stringContaining(about.id),
    },
    {
      id: about.id,
      name: 'About us',
      title: 'About Acme',
      document: expect.stringContaining(homePageId),
    },
  ]);
  // It is not on the internet until its person publishes it.
  expect(
    await db
      .select({ live: partTargets.liveReleaseId, slug: partTargets.siteSlug })
      .from(partTargets)
      .where(eq(partTargets.partId, part.id)),
  ).toEqual([{ live: null, slug: null }]);
  expect(await owner.listDrafts(projectId)).toEqual([]);
  expect(
    await db
      .select({
        operation: auditEvents.operation,
        agentId: auditEvents.agentId,
      })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, projectId),
          sql`${auditEvents.operation} LIKE 'app_draft.%'`,
        ),
      )
      .orderBy(asc(sql`rowid`)),
  ).toEqual([
    { operation: 'app_draft.started', agentId },
    { operation: 'app_draft.changed', agentId },
    { operation: 'app_draft.changed', agentId },
    { operation: 'app_draft.accepted', agentId: null },
  ]);
});

it('adds only some pages of an app, and keeps the others in the draft as changes to it', async () => {
  const { projectId, ownerId, owner, agent } = await setUp();
  const edits = createAppEdits(db, ownerId);
  const { draftId, homePageId } = await agent.startDraft(projectId, 'New site');
  const about = await agent.addPage(projectId, draftId, { name: 'About' });
  const contact = await agent.addPage(projectId, draftId, {
    name: 'Contact',
    edits: [
      text('about', 'About', {
        action: { type: 'navigate', pageId: about.id },
      }),
    ],
  });
  const { version, pages } = await owner.previewDraft(projectId, draftId);
  expect(pages).toMatchObject([
    {
      name: 'Home',
      files: [{ name: 'Home', file: 'index.html' }],
      isHome: true,
    },
    {
      name: 'About',
      files: [{ name: 'About', file: 'about/index.html' }],
      isHome: false,
    },
    {
      name: 'Contact',
      files: [{ name: 'Contact', file: 'contact/index.html' }],
      isHome: false,
    },
  ]);

  const accept = (left: string[]) =>
    owner.acceptDraft(projectId, draftId, version, left);
  await expect(accept([homePageId])).rejects.toThrow('opens with');
  await expect(accept([about.id])).rejects.toThrow(
    'Contact links to About, which is new and left out',
  );
  const part = await accept([about.id, contact.id]);
  expect(part.left).toBe(2);

  const pagesOf = async () =>
    (
      await db
        .select({ id: projectPages.id })
        .from(projectPages)
        .where(eq(projectPages.partId, part.id))
    ).map(({ id }) => id);
  expect(await pagesOf()).toEqual([homePageId]);

  // The agent goes on with the same draft, and its person with the rest of it.
  await agent.changePage(projectId, draftId, about.id, {
    settings: { seo: { title: 'About us' } },
  });
  const review = await edits.reviewEdits(projectId, draftId);
  expect(review.name).toBe('New site');
  expect(review.pages).toMatchObject([
    { id: about.id, before: undefined },
    { id: contact.id, before: undefined },
  ]);
  expect(
    await edits.acceptEdits(projectId, draftId, review.version, [
      about.id,
      contact.id,
    ]),
  ).toMatchObject({ appId: part.id, left: 0 });
  expect(await pagesOf()).toHaveLength(3);
  expect(await owner.listDrafts(projectId)).toEqual([]);

  // Each time is kept, with only what was accepted then.
  const page = {
    kind: 'page',
    revision: 1,
    document: JSON.stringify({ slug: null }),
    before: null,
  };
  expect(await closedIn(projectId)).toMatchObject([
    {
      draftId,
      agentId,
      kind: 'app',
      resourceId: part.id,
      name: 'New site',
      outcome: 'accepted',
      byAgent: false,
      changes: [{ ...page, resourceId: homePageId }],
    },
    {
      draftId,
      kind: 'edits',
      name: 'New site',
      changes: [
        { ...page, resourceId: about.id, name: 'About' },
        { ...page, resourceId: contact.id, name: 'Contact' },
      ],
    },
  ]);
});

it('keeps every edit an agent makes at the same time', async () => {
  const { projectId, agent } = await setUp();
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  await Promise.all(
    ['one', 'two'].map((id) =>
      agent.changePage(projectId, draftId, homePageId, {
        edits: [text(id, id)],
      }),
    ),
  );
  const page = await agent.readPage(projectId, draftId, homePageId);
  expect(page.document.nodes.map(({ id }) => id).sort()).toEqual([
    'one',
    'root',
    'two',
  ]);
});

it('accepts only what the person looked at', async () => {
  const { projectId, owner, agent } = await setUp();
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  const seen = await owner.previewDraft(projectId, draftId);
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [text('late', 'Added later')],
  });
  const before = await appsOf(projectId);
  await expect(
    owner.acceptDraft(projectId, draftId, seen.version),
  ).rejects.toMatchObject({ details: { reason: 'changed' } });
  expect(await appsOf(projectId)).toEqual(before);

  await owner.discardDraft(projectId, draftId);
  await expect(
    agent.readPage(projectId, draftId, homePageId),
  ).rejects.toMatchObject({ details: { reason: 'missing' } });
  expect(
    await db
      .select()
      .from(draftChanges)
      .where(eq(draftChanges.draftId, draftId)),
  ).toEqual([]);

  // Nothing else has what was discarded, so all of it is kept for a while.
  const [closed] = await closedIn(projectId);
  expect(closed).toMatchObject({
    kind: 'app',
    name: 'Site',
    outcome: 'discarded',
    changes: [{ kind: 'page', resourceId: homePageId, revision: null }],
  });
  expect(closed!.changes[0]!.document).toContain('Added later');
  const day = 24 * 60 * 60 * 1000;
  await forgetDiscarded(db, new Date(Date.now() + 29 * day));
  expect(await closedIn(projectId)).toHaveLength(1);
  await forgetDiscarded(db, new Date(Date.now() + 31 * day));
  expect(await closedIn(projectId)).toEqual([]);
});

it('refuses pages that would not work in the project', async () => {
  const { projectId, agent, store } = await setUp();
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  const missing = crypto.randomUUID();

  await expect(
    agent.changePage(projectId, draftId, homePageId, {
      edits: [
        text('title', 'Title', {
          appearance: { color: { token: 'tok_nothing' } },
          action: { type: 'navigate', pageId: missing },
        }),
        {
          do: 'add',
          elements: [
            {
              id: 'photo',
              parentId: 'root',
              type: 'image',
              assetId: missing,
              height: { mode: 'fixed', value: 100 },
            },
          ],
        },
      ],
    }),
  ).rejects.toThrow(/tok_nothing[^]+image[^]+link to/);

  const about = await agent.addPage(projectId, draftId, {
    name: 'About',
    slug: 'about',
  });
  await expect(
    agent.addPage(projectId, draftId, { name: 'Other', slug: 'about' }),
  ).rejects.toMatchObject({ code: 'page_slug_taken' });
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [
      text('more', 'More', { action: { type: 'navigate', pageId: about.id } }),
    ],
  });
  await expect(
    store.removeChange(projectId, draftId, 'page', about.id),
  ).rejects.toThrow('Home');
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [{ do: 'remove', id: 'more' }],
  });
  await store.removeChange(projectId, draftId, 'page', about.id);
  await expect(
    store.removeChange(projectId, draftId, 'page', homePageId),
  ).rejects.toMatchObject({ details: { reason: 'last' } });
});

it('builds components with the app, which copies follow', async () => {
  const { projectId, ownerId, owner, agent, store } = await setUp();
  const [existing] = await appsOf(projectId);
  const own = {
    id: crypto.randomUUID(),
    name: 'Site header',
    scope: { apps: [existing!.id] },
    design: createPageDocument(),
    props: [],
  };
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  const about = await agent.addPage(projectId, draftId, { name: 'About' });
  const header = await agent.addComponent(projectId, draftId, {
    name: 'Site header',
    props: [{ id: 'title', name: 'Title', kind: 'text', default: 'Acme' }],
    edits: [
      text('words', 'Title', {
        links: { text: [{ prop: 'title' }] },
        action: { type: 'navigate', pageId: about.id },
      }),
    ],
  });
  const copy = (props: object): PageEdit => ({
    do: 'add',
    elements: [
      {
        id: 'header',
        parentId: 'root',
        type: 'component',
        component: header.id,
        props,
      },
    ],
  });
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [copy({})],
  });
  await agent.changePage(projectId, draftId, about.id, {
    edits: [copy({ title: 'About Acme' })],
  });
  await agent.changeComponent(projectId, draftId, header.id, {
    edits: [
      {
        do: 'change',
        id: 'words',
        set: { links: { text: ['* ', { prop: 'title' }] } },
      },
    ],
  });

  // What something else needs stays, wherever that is.
  await expect(
    store.removeChange(projectId, draftId, 'component', header.id),
  ).rejects.toThrow('Home, About');
  await expect(
    store.removeChange(projectId, draftId, 'page', about.id),
  ).rejects.toThrow('Site header');

  // Meanwhile the project gets a component of the same name.
  await createComponents(db, ownerId).saveComponents(projectId, 0, {
    version: 1,
    components: [own],
  });
  const { files, version } = await owner.previewDraft(projectId, draftId);
  const pageAt = (path: string) =>
    files.find((file) => file.path === path)?.body;
  expect(pageAt('index.html')).toContain('* Acme');
  expect(pageAt('about/index.html')).toContain('* About Acme');

  const app = await owner.acceptDraft(projectId, draftId, version);
  const saved = await createComponents(db, ownerId).getComponents(projectId);
  expect(saved.revision).toBe(2);
  expect(saved.components.components).toMatchObject([
    own,
    { id: header.id, name: 'Site header 2', scope: { apps: [app.id] } },
  ]);
});

/** A project with a Backend, and a draft with authors, posts and their pages. */
async function setUpPosts() {
  const project = await setUp('web-app-with-backend');
  const { projectId, ownerId, agent, data, content, drafted } = project;
  const [backend] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  const authors = await content.addCollection(projectId, draftId, {
    name: 'Authors',
    fields: [{ name: 'Name', type: 'text', required: true }],
  });
  const posts = await content.addCollection(projectId, draftId, {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text', required: true },
      { name: 'Author', type: 'reference', collectionId: authors.id },
    ],
  });
  const [sam] = await drafted.addItems(projectId, draftId, authors.id, [
    { values: { Name: 'Sam' } },
  ]);
  const items = await drafted.addItems(projectId, draftId, posts.id, [
    { values: { title: 'Hello', Author: sam!.id } },
    { values: { Title: 'Hello' } },
  ]);
  const all = await data.addVariable(projectId, draftId, {
    name: 'All posts',
    source: {
      type: 'query',
      sql: 'SELECT posts.title, posts.slug, authors.name AS author FROM posts LEFT JOIN authors ON authors.id = posts.author',
      inputs: {},
    },
  });
  const one = await data.addVariable(projectId, draftId, {
    name: 'Post',
    source: {
      type: 'query',
      sql: 'SELECT title FROM posts WHERE slug = :slug LIMIT 1',
      inputs: { slug: { type: 'path', name: 'slug', sample: 'hello' } },
    },
  });
  const value = (item: typeof all, column: string) => ({
    variable: item.id,
    column: item.columns.find(({ name }) => name.toLowerCase() === column)!.key,
  });
  const post = await agent.addPage(projectId, draftId, {
    name: 'Post',
    slug: 'posts',
    itemsOf: posts.id,
    edits: [text('title', 'Title', { links: { text: [value(one, 'title')] } })],
  });
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'list',
            parentId: 'root',
            type: 'rectangle',
            list: { variable: all.id },
          },
          {
            id: 'line',
            parentId: 'list',
            type: 'text',
            text: 'Post',
            links: {
              text: [value(all, 'title'), ' by ', value(all, 'author')],
            },
            action: { type: 'navigate', pageId: post.id },
          },
        ],
      },
    ],
  });

  return {
    ...project,
    backendId: backend!.id,
    draftId,
    homePageId,
    authors,
    posts,
    items,
    sam: sam!,
    all,
    one,
    post,
    collections: createCollections(db, ownerId),
    variables: createVariables(db, ownerId),
  };
}

it('adds the collections, items and variables an app shows along with it', async () => {
  const { projectId, backendId, draftId, owner, ...made } = await setUpPosts();
  const { posts, authors, items, sam, collections, variables } = made;
  expect(items.map(({ slug }) => slug)).toEqual(['hello', 'hello-2']);

  const { files, version } = await owner.previewDraft(projectId, draftId);
  const pageAt = (path: string) =>
    files.find((file) => file.path === path)?.body;
  expect(pageAt('index.html')).toContain('Hello by Sam');
  expect(pageAt('index.html')).toContain('href="/posts/hello-2/"');
  expect(pageAt('posts/hello/index.html')).toContain('Hello');

  // Until then the project has none of it, and neither do its sites.
  expect(await collections.listCollections(projectId, backendId)).toEqual([]);
  const other = await setUp();
  const queries = createPublishedQueries(db);

  for (const from of [
    { projectId, backendId },
    { projectId: other.projectId, backendId, draftId },
  ]) {
    expect(await queries.publishedAddresses(from, posts)).toEqual([]);
  }

  // Meanwhile the project gets a variable of the same name.
  await variables.saveVariables(projectId, 0, {
    version: 1,
    variables: [
      {
        id: crypto.randomUUID(),
        name: 'All posts',
        source: { type: 'value', value: 1 },
        scope: { project: true, apps: [], pages: [] },
        loading: 'automatic',
      },
    ],
  });
  const app = await owner.acceptDraft(projectId, draftId, version);
  expect(await collections.listCollections(projectId, backendId)).toMatchObject(
    [
      { id: authors.id, slug: 'authors' },
      { id: posts.id, slug: 'posts', fields: posts.fields },
    ],
  );
  const saved = await variables.getVariables(projectId);
  expect(saved.revision).toBe(2);
  expect(saved.variables.variables).toMatchObject([
    { name: 'All posts' },
    { id: made.all.id, name: 'All posts 2', scope: { apps: [app.id] } },
    { id: made.one.id, name: 'Post', scope: { apps: [app.id] } },
  ]);

  // Its items are published, and there to design with.
  const [published] = await queries.publishedAddresses(
    { projectId, backendId },
    authors,
  );
  expect(published).toEqual({ slug: 'sam', title: 'Sam' });

  for (const environment of ['live', 'development'] as const) {
    expect(
      await db
        .select({
          id: collectionItems.id,
          position: collectionItems.position,
          draft: collectionItems.draft,
          publishedRevision: collectionItems.publishedRevision,
        })
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.collectionId, posts.id),
            eq(collectionItems.environment, environment),
          ),
        )
        .orderBy(asc(collectionItems.position)),
    ).toEqual(
      items.map(({ id }, position) => ({
        id,
        position,
        draft:
          position === 0 ? expect.stringContaining(sam.id) : expect.any(String),
        publishedRevision: environment === 'live' ? 1 : null,
      })),
    );
  }

  // The page for each item has the address that Studio gives one.
  expect(
    await db
      .select({ slug: projectPages.slug })
      .from(projectPages)
      .where(eq(projectPages.id, made.post.id)),
  ).toEqual([{ slug: 'posts/:slug' }]);
});

it('adds nothing when the project has the address of a collection by then', async () => {
  const { projectId, backendId, draftId, owner, content, ...made } =
    await setUpPosts();
  const { version } = await owner.previewDraft(projectId, draftId);
  await made.collections.createCollection(projectId, backendId, {
    name: 'Posts',
    fields: [
      { id: crypto.randomUUID(), name: 'Title', type: 'text', required: false },
    ],
  });
  const before = await appsOf(projectId);
  await expect(owner.acceptDraft(projectId, draftId, version)).rejects.toThrow(
    'posts',
  );
  expect(await appsOf(projectId)).toEqual(before);

  await content.changeCollection(projectId, draftId, made.posts.id, {
    slug: 'news',
  });
  const next = await owner.previewDraft(projectId, draftId);
  await owner.acceptDraft(projectId, draftId, next.version);
  expect(
    await made.collections.listCollections(projectId, backendId),
  ).toMatchObject([{ slug: 'posts' }, { slug: 'authors' }, { slug: 'news' }]);
});

it('says what is wrong with the data of an app', async () => {
  const {
    projectId,
    draftId,
    homePageId,
    agent,
    data,
    content,
    drafted,
    store,
    ...made
  } = await setUpPosts();
  const { posts, authors, sam, all } = made;
  const add = (values: Record<string, unknown>) =>
    drafted.addItems(projectId, draftId, posts.id, [
      { values: { Title: 'Fine' } },
      { values },
    ]);

  await expect(add({ Titel: 'Hi' })).rejects.toThrow('Title, Author');
  await expect(add({})).rejects.toThrow('Fill in Title');
  await expect(add({ Title: 'Hi', Author: posts.id })).rejects.toThrow(
    posts.id,
  );
  const read = await drafted.readCollection(projectId, draftId, posts.id);
  expect(read.items).toHaveLength(2);

  await expect(
    data.changeVariable(projectId, draftId, all.id, {
      source: { type: 'query', sql: 'SELECT nothing FROM posts', inputs: {} },
    }),
  ).rejects.toThrow('nothing');
  await expect(
    content.changeCollection(projectId, draftId, posts.id, {
      addFields: [{ name: 'Date', type: 'date', required: true }],
    }),
  ).rejects.toThrow('Date');
  await expect(
    agent.changePage(projectId, draftId, homePageId, {
      edits: [
        text('wrong', 'W', {
          links: { text: [{ variable: all.id, column: 'gone' }] },
        }),
      ],
    }),
  ).rejects.toThrow('Home: shows a column');

  // What something else uses stays, but a collection goes with its items.
  const remove = (kind: 'item' | 'collection' | 'variable', id: string) =>
    store.removeChange(projectId, draftId, kind, id);
  await expect(remove('item', sam.id)).rejects.toThrow('hello');
  await expect(remove('collection', authors.id)).rejects.toThrow(
    'Posts, All posts',
  );
  await expect(remove('variable', all.id)).rejects.toThrow('Home');
  const spare = await content.addCollection(projectId, draftId, {
    name: 'Spare',
    fields: [{ name: 'Title', type: 'text' }],
  });
  await drafted.addItems(projectId, draftId, spare.id, [
    { values: { Title: 'One' } },
  ]);
  await remove('collection', spare.id);
  expect((await store.readDraft(projectId, draftId)).items).toHaveLength(3);
});

it('says what is wrong with a component', async () => {
  const { projectId, agent } = await setUp();
  const { draftId } = await agent.startDraft(projectId, 'Site');
  const card = { name: 'Card', props: [] };
  const { id } = await agent.addComponent(projectId, draftId, card);

  await expect(agent.addComponent(projectId, draftId, card)).rejects.toThrow(
    'Two components are called Card',
  );
  await expect(
    agent.changeComponent(projectId, draftId, id, {
      edits: [text('title', 'T', { links: { text: [{ prop: 'none' }] } })],
    }),
  ).rejects.toThrow('valid prop');
  await expect(
    agent.changeComponent(projectId, draftId, id, {
      edits: [
        {
          do: 'add',
          elements: [
            { id: 'self', parentId: 'root', type: 'component', component: id },
          ],
        },
      ],
    }),
  ).rejects.toThrow('cannot contain itself');
  await expect(
    agent.changeComponent(projectId, draftId, id, {
      edits: [
        text('title', 'T', { appearance: { color: { token: 'tok_x' } } }),
      ],
    }),
  ).rejects.toThrow('tok_x');
});

it('lets agents only build, and each person only see their own drafts', async () => {
  const { projectId, owner, agent } = await setUp();
  const { draftId, homePageId } = await agent.startDraft(projectId, 'Site');
  const { version } = await owner.previewDraft(projectId, draftId);
  const denied = { code: 'access_denied' };

  // Only a person decides, and Studio has its own way to add an app.
  await expect(
    agent.acceptDraft(projectId, draftId, version),
  ).rejects.toMatchObject(denied);
  await expect(agent.discardDraft(projectId, draftId)).rejects.toMatchObject(
    denied,
  );
  await expect(owner.startDraft(projectId, 'Site')).rejects.toMatchObject(
    denied,
  );

  // A designer can change pages, but cannot add an app.
  const designerId = await person();
  await db
    .insert(applicationGrants)
    .values({ applicationId: projectId, userId: designerId, role: 'designer' });
  const strangerId = await person();

  for (const id of [designerId, strangerId]) {
    await expect(
      createAppDrafts(db, id, agentId).startDraft(projectId, 'Site'),
    ).rejects.toMatchObject(denied);
    await expect(
      createAppDrafts(db, id).acceptDraft(projectId, draftId, version),
    ).rejects.toMatchObject(denied);
  }

  // Someone with a project of their own cannot reach it from there.
  const other = await setUp();
  await expect(
    other.owner.previewDraft(other.projectId, draftId),
  ).rejects.toMatchObject({ details: { reason: 'missing' } });
  await expect(
    other.agent.changePage(other.projectId, draftId, homePageId, {
      name: 'Mine',
    }),
  ).rejects.toMatchObject({ details: { reason: 'missing' } });
  await expect(
    other.data.addVariable(other.projectId, draftId, {
      name: 'Mine',
      source: { type: 'value', value: 1 },
    }),
  ).rejects.toMatchObject({ details: { reason: 'missing' } });
});

it('drops drafts that nobody changed for seven days, and the oldest of many', async () => {
  const { projectId, ownerId, owner, agent } = await setUp();
  const old = await agent.startDraft(projectId, 'Old');
  await db
    .update(drafts)
    .set({ expiresAt: new Date(Date.now() - 1) })
    .where(eq(drafts.id, old.draftId));
  await expect(
    owner.previewDraft(projectId, old.draftId),
  ).rejects.toMatchObject({ details: { reason: 'missing' } });

  // Proposed themes do not count as apps.
  const themeId = crypto.randomUUID();
  await db.insert(drafts).values({
    id: themeId,
    applicationId: projectId,
    ownerId,
    agentId,
    createdAt: new Date(0),
    expiresAt: new Date(Date.now() + 60_000),
  });
  await db.insert(draftChanges).values({
    draftId: themeId,
    kind: 'theme',
    resourceId: projectId,
    revision: 1,
    document: '{}',
  });

  for (let index = 0; index <= 20; index += 1) {
    await agent.startDraft(projectId, `App ${index}`);
  }

  const kept = await owner.listDrafts(projectId);
  expect(kept).toHaveLength(20);
  expect(kept.at(-1)?.name).toBe('App 1');
  expect(
    await db.select().from(drafts).where(eq(drafts.id, themeId)),
  ).toHaveLength(1);
});
