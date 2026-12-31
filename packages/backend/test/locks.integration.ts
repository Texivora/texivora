import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  projectAssets,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import {
  type Component,
  createPageDocument,
  type PageDocument,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { server as permissionsServer } from '@texivora/permissions-plugin/server';
import { eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createAppDrafts,
  createAppEdits,
  createComponents,
  createDraftRemovals,
  createManagement,
  createPageContents,
  createPages,
  createPluginServers,
  createProjects,
} from './helpers';

const agentId = 'https://claude.ai/oauth/claude-code-client-metadata';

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

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of (
      await readFile(new URL(filename, directory), 'utf8')
    )
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});
afterAll(() => runtime.dispose());

/** As a rule about all of an element says it. */
const everything: string[] = [];
const box = placedGeometry({ x: 0, y: 0, width: 240, height: 120 });

type Lock = { resourceId: string; elementId: string; action?: string };

/** Locks elements for everyone but the owner, through the plugin's server. */
function createLocks(actorId: string) {
  function run(projectId: string, name: string, lock: Lock, more = {}) {
    const { resourceId, elementId, action = 'editor.editPages' } = lock;

    return createPluginServers(db, actorId).run(
      projectId,
      permissionsServer.id,
      {
        kind: 'action',
        name,
        input: {
          role: null,
          action,
          target: [resourceId, elementId],
          ...more,
        },
      },
    );
  }

  return {
    setLock: (
      projectId: string,
      { parts, ...lock }: Lock & { parts: string[] },
    ) => run(projectId, 'saveRule', lock, { parts }),
    liftLock: (projectId: string, lock: Lock) =>
      run(projectId, 'deleteRule', lock),
    listRules: (projectId: string) =>
      createPluginServers(db, actorId).run(projectId, permissionsServer.id, {
        kind: 'query',
        name: 'rules',
      }),
  };
}

function text(id: string, parentId: string, words: string): PageNode {
  return {
    id,
    parentId,
    name: id,
    type: 'text',
    variant: 'paragraph',
    text: words,
    ...box,
  };
}

function withNodes(document: PageDocument, nodes: PageNode[]): PageDocument {
  return { ...document, nodes: [...document.nodes, ...nodes] };
}

/** The page with other words in one of its texts. */
function withWords(document: PageDocument, id: string, words: string) {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === id ? { ...node, text: words } : node,
    ),
  } as PageDocument;
}

/** A page with a hero, a footer and a copy of a badge, shared with a designer. */
async function fixture() {
  const owner = crypto.randomUUID();
  const designer = crypto.randomUUID();
  await db.insert(user).values(
    [owner, designer].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Locks test',
    })),
  );
  const workspace = await createManagement(db, owner).saveWorkspace({
    name: 'Locks',
  });
  const { id: projectId } = await createProjects(db, owner).createProject(
    workspace.id,
    { name: 'Site', description: '', start: 'website' },
  );
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: designer,
    role: 'designer',
  });
  const [app] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(eq(projectParts.applicationId, projectId));
  const [home] = await db
    .select({ id: projectPages.id })
    .from(projectPages)
    .where(eq(projectPages.applicationId, projectId));

  if (!app || !home) {
    throw new Error('A new project has an app and its Home page.');
  }

  const empty = createPageDocument();
  const root = empty.nodes[0]!.id;
  const badge: Component = {
    id: crypto.randomUUID(),
    name: 'Badge',
    scope: { apps: [app.id] },
    design: withNodes(empty, [text('label', root, 'Made here')]),
    props: [],
  };
  await createComponents(db, owner).saveComponents(projectId, 0, {
    version: 1,
    components: [badge],
  });
  const document = withNodes(empty, [
    text('hero', root, 'Hello'),
    text('footer', root, 'All rights reserved'),
    {
      id: 'copy',
      parentId: root,
      name: 'copy',
      type: 'component',
      component: badge.id,
      ...box,
    },
  ]);
  const saved = await createPages(db, owner).savePage(
    projectId,
    app.id,
    home.id,
    1,
    { name: 'Home', document },
  );

  /** Saves the page as someone else than its owner. */
  function save(changed: PageDocument, autosave = false) {
    return createPages(db, designer).savePage(
      projectId,
      app!.id,
      home!.id,
      saved.revision,
      { name: 'Home', document: changed, autosave },
    );
  }

  return {
    owner,
    designer,
    projectId,
    partId: app.id,
    pageId: home.id,
    badge,
    document,
    save,
    locks: createLocks(owner),
  };
}

const locked = { code: 'element_limited' };

/** Lets someone else do only what this role does, or nothing without one. */
async function person(projectId?: string, role?: 'editor' | 'viewer') {
  const id = crypto.randomUUID();
  await db
    .insert(user)
    .values({ id, email: `${id}@example.test`, name: 'Client' });

  if (projectId && role) {
    await db
      .insert(applicationGrants)
      .values({ applicationId: projectId, userId: id, role });
  }

  return id;
}

describe('someone who changes only what pages say', () => {
  const hi = [{ kind: 'text' as const, id: 'hero', words: ['Hi'] }];

  it('saves that, sees it before, and can’t change anything else', async () => {
    const { owner, projectId, partId, pageId, document, locks } =
      await fixture();
    await locks.setLock(projectId, {
      resourceId: pageId,
      elementId: 'footer',
      parts: everything,
    });
    const editor = await person(projectId, 'editor');
    const contents = createPageContents(db, editor);
    const place = [projectId, partId, pageId] as const;
    const read = await contents.readContents(...place);
    // The footer is locked, and the badge says nothing of its own.
    expect(read.contents.map(({ id }) => id)).toEqual(['hero']);

    const { file, files } = await contents.previewContents(...place, hi);
    expect(files.find(({ path }) => path === file)?.body).toContain('>Hi<');
    await expect(
      contents.saveContents(...place, read.revision, [
        { kind: 'text', id: 'footer', words: ['Mine'] },
      ]),
    ).rejects.toMatchObject(locked);
    const saved = await contents.saveContents(...place, read.revision, hi);
    expect(
      (await createPages(db, owner).getPage(...place)).document,
    ).toMatchObject(withWords(document, 'hero', 'Hi'));

    // What they saw is not what is there now.
    await expect(
      contents.saveContents(...place, read.revision, hi),
    ).rejects.toMatchObject({ code: 'revision_conflict' });

    const pages = createPages(db, editor);
    await expect(
      pages.savePage(...place, saved.revision, { name: 'Home', document }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(pages.getPage(...place)).rejects.toMatchObject({
      code: 'access_denied',
    });
  });

  it('changes what is around something locked', async () => {
    const { owner, projectId, partId, pageId, locks } = await fixture();
    const place = [projectId, partId, pageId] as const;
    const pages = createPages(db, owner);
    const { document, revision } = await pages.getPage(...place);
    const root = document.nodes[0]!.id;
    const assetId = crypto.randomUUID();
    await db.insert(projectAssets).values({
      id: assetId,
      applicationId: projectId,
      key: assetId,
      name: 'bread.png',
      contentType: 'image/png',
      size: 1,
      width: 1,
      height: 1,
      actorId: owner,
    });
    await pages.savePage(...place, revision, {
      name: 'Home',
      document: withNodes(document, [
        {
          ...text('linked', root, 'See our menu'),
          links: {
            text: [
              'See ',
              {
                words: 'our menu',
                action: { type: 'openUrl', url: 'https://example.com' },
              },
            ],
          },
        } as PageNode,
        {
          id: 'photo',
          parentId: root,
          name: 'photo',
          type: 'image',
          assetId,
          alt: 'Bread',
          fit: 'fill',
          ...box,
        } as PageNode,
      ]),
    });

    for (const [elementId, part] of [
      ['linked', 'links'],
      ['photo', 'text'],
    ] as const) {
      await locks.setLock(projectId, {
        resourceId: pageId,
        elementId,
        parts: [part],
      });
    }

    const editor = await person(projectId, 'editor');
    const { contents } = await createPageContents(db, editor).readContents(
      ...place,
    );
    expect(contents.slice(-2)).toEqual([
      expect.objectContaining({
        id: 'linked',
        pieces: [
          { kind: 'words', words: 'See ' },
          { kind: 'link', words: 'our menu', isLocked: true },
        ],
      }),
      { id: 'photo', kind: 'image', label: 'photo', assetId },
    ]);
  });

  it('is not someone who only looks, or has another project', async () => {
    const { projectId, partId, pageId } = await fixture();
    const other = await fixture();

    for (const id of [
      await person(projectId, 'viewer'),
      await person(other.projectId, 'editor'),
      other.owner,
    ]) {
      const contents = createPageContents(db, id);
      const place = [projectId, partId, pageId] as const;

      for (const attempt of [
        () => contents.readContents(...place),
        () => contents.previewContents(...place, hi),
        () => contents.saveContents(...place, 2, hi),
      ]) {
        await expect(attempt()).rejects.toMatchObject({
          code: 'access_denied',
        });
      }
    }
  });
});

describe('locks', () => {
  it('are kept by every save of a page, except those of the owner', async () => {
    const { owner, designer, projectId, partId, pageId, locks, ...page } =
      await fixture();
    await locks.setLock(projectId, {
      resourceId: pageId,
      elementId: 'footer',
      parts: everything,
    });
    const changed = withWords(page.document, 'footer', 'Mine');
    const other = await createPages(db, owner).createPage(
      projectId,
      partId,
      'Other',
    );

    await expect(page.save(changed)).rejects.toMatchObject(locked);
    await expect(page.save(changed, true)).rejects.toMatchObject(locked);
    await expect(
      createPages(db, designer).deletePage(projectId, partId, pageId, 2),
    ).rejects.toMatchObject(locked);
    await createPages(db, designer).deletePage(projectId, partId, other.id, 1);

    const saved = await page.save(withWords(page.document, 'hero', 'Hi'));
    expect(
      await createPages(db, owner).savePage(
        projectId,
        partId,
        pageId,
        saved.revision,
        { name: 'Home', document: changed },
      ),
    ).toMatchObject({ revision: saved.revision + 1 });
  });

  it('are kept by components, on their own and in locked copies', async () => {
    const { designer, projectId, pageId, badge, locks } = await fixture();
    const changed = {
      ...badge,
      design: withWords(badge.design, 'label', 'Mine'),
    };
    const save = (...components: Component[]) =>
      createComponents(db, designer).saveComponents(projectId, 1, {
        version: 1,
        components,
      });
    const ofCopy = { resourceId: pageId, elementId: 'copy' };
    const ofLabel = {
      resourceId: badge.id,
      elementId: 'label',
      action: 'editor.editComponents',
    };

    await locks.setLock(projectId, { ...ofCopy, parts: ['text'] });
    await expect(save(changed)).rejects.toMatchObject(locked);
    await expect(save()).rejects.toMatchObject(locked);
    await locks.liftLock(projectId, ofCopy);
    await locks.setLock(projectId, { ...ofLabel, parts: ['text'] });
    await expect(save(changed)).rejects.toMatchObject(locked);
    await expect(save()).rejects.toMatchObject(locked);
    await locks.liftLock(projectId, ofLabel);
    expect(await save(changed)).toMatchObject({ revision: 2 });
  });

  it('are kept by agents and by what they drafted before', async () => {
    const { designer, projectId, partId, pageId, badge, locks } =
      await fixture();
    const agent = createAppDrafts(db, designer, agentId);
    const edits = createAppEdits(db, designer, agentId);
    const removals = createDraftRemovals(db, designer, agentId);
    const review = createAppEdits(db, designer);
    const change = {
      edits: [
        { do: 'change' as const, id: 'footer', set: { text: 'By an agent' } },
      ],
    };
    const { draftId } = await edits.startEdits(projectId, partId);
    await agent.changePage(projectId, draftId, pageId, change);
    await locks.setLock(projectId, {
      resourceId: pageId,
      elementId: 'footer',
      parts: ['text'],
    });
    await locks.setLock(projectId, {
      resourceId: badge.id,
      elementId: 'label',
      action: 'editor.editComponents',
      parts: ['text'],
    });

    const { version } = await review.reviewEdits(projectId, draftId);
    await expect(
      review.acceptEdits(projectId, draftId, version, [pageId]),
    ).rejects.toMatchObject(locked);

    const next = await edits.startEdits(projectId, partId);
    await expect(
      agent.changePage(projectId, next.draftId, pageId, change),
    ).rejects.toMatchObject(locked);
    await expect(
      agent.changeComponent(projectId, next.draftId, badge.id, {
        edits: [{ do: 'change', id: 'label', set: { text: 'By an agent' } }],
      }),
    ).rejects.toMatchObject(locked);
    await agent.addPage(projectId, next.draftId, { name: 'Other' });
    await expect(
      removals.remove(projectId, next.draftId, 'page', pageId),
    ).rejects.toMatchObject(locked);
  });

  it('are set and lifted only by the owner, in their own projects', async () => {
    const { owner, designer, projectId, pageId, locks } = await fixture();
    const other = await fixture();
    const lock = { resourceId: pageId, elementId: 'footer' };
    const listLimits = (actorId: string) =>
      createManagement(db, actorId).listLimits(projectId);
    await locks.setLock(projectId, { ...lock, parts: ['text'] });
    // Another one about the same takes its place.
    await locks.setLock(projectId, { ...lock, parts: ['size'] });

    for (const someone of [designer, other.owner]) {
      const theirs = createLocks(someone);
      await expect(
        theirs.setLock(projectId, { ...lock, parts: ['links'] }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(theirs.liftLock(projectId, lock)).rejects.toMatchObject({
        code: 'access_denied',
      });
      await expect(theirs.listRules(projectId)).rejects.toMatchObject({
        code: 'access_denied',
      });
    }

    await expect(listLimits(other.owner)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(await listLimits(owner)).toEqual([]);
    expect(await listLimits(designer)).toEqual([
      {
        action: 'editor.editPages',
        target: [pageId, 'footer'],
        parts: ['size'],
      },
    ]);
  });
});
