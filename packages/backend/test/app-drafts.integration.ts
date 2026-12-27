import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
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
import {
  createAppDrafts,
  createComponents,
  createManagement,
  createProjects,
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
async function setUp() {
  const ownerId = await person();
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Workspace',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Acme', description: '', start: 'website' },
  );

  return {
    ownerId,
    projectId: project.id,
    owner: createAppDrafts(db, ownerId),
    agent: createAppDrafts(db, ownerId, agentId),
  };
}

function text(id: string, words: string, more: object = {}): PageEdit {
  return {
    do: 'add',
    elements: [{ id, parentId: 'root', type: 'text', text: words, ...more }],
  };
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
    title: 'About Acme',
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
        title: pageRevisions.title,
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
});

it('refuses pages that would not work in the project', async () => {
  const { projectId, agent } = await setUp();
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
  await expect(agent.removePage(projectId, draftId, about.id)).rejects.toThrow(
    'Home',
  );
  await agent.changePage(projectId, draftId, homePageId, {
    edits: [{ do: 'remove', id: 'more' }],
  });
  await agent.removePage(projectId, draftId, about.id);
  await expect(
    agent.removePage(projectId, draftId, homePageId),
  ).rejects.toMatchObject({ details: { reason: 'last' } });
});

it('builds components with the app, which copies follow', async () => {
  const { projectId, ownerId, owner, agent } = await setUp();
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
    agent.removeComponent(projectId, draftId, header.id),
  ).rejects.toThrow('Home, About');
  await expect(agent.removePage(projectId, draftId, about.id)).rejects.toThrow(
    'Site header',
  );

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
