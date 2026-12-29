import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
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
  propertyGroup,
} from '@texivora/kernel';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import {
  createAppDrafts,
  createAppEdits,
  createComponents,
  createDraftRemovals,
  createLocks,
  createManagement,
  createPages,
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

const everything = propertyGroup.options;
const box = placedGeometry({ x: 0, y: 0, width: 240, height: 120 });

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
    locks: createLocks(db, owner),
  };
}

const locked = { code: 'locked' };

describe('locks', () => {
  it('are kept by every save of a page, except those of the owner', async () => {
    const { owner, designer, projectId, partId, pageId, locks, ...page } =
      await fixture();
    await locks.setLock(projectId, {
      resourceId: pageId,
      elementId: 'footer',
      groups: everything,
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
    const ofLabel = { resourceId: badge.id, elementId: 'label' };

    await locks.setLock(projectId, { ...ofCopy, groups: ['text'] });
    await expect(save(changed)).rejects.toMatchObject(locked);
    await expect(save()).rejects.toMatchObject(locked);
    await locks.liftLock(projectId, ofCopy);
    await locks.setLock(projectId, { ...ofLabel, groups: ['text'] });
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
      groups: ['text'],
    });
    await locks.setLock(projectId, {
      resourceId: badge.id,
      elementId: 'label',
      groups: ['text'],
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

  it('stop a save that began before they were set', async () => {
    const { designer, projectId, pageId, locks } = await fixture();
    const guard = await createLocks(db, designer).requireKept(projectId, {});
    const holds = async () =>
      (await db.all<{ holds: number }>(sql`SELECT ${guard} AS holds`))[0]
        ?.holds;

    expect(await holds()).toBe(1);
    await locks.setLock(projectId, {
      resourceId: pageId,
      elementId: 'footer',
      groups: ['text'],
    });
    expect(await holds()).toBe(0);
  });

  it('are set and lifted only by the owner, in their own projects', async () => {
    const { designer, projectId, pageId, locks } = await fixture();
    const other = await fixture();
    const lock = { resourceId: pageId, elementId: 'footer' };
    await locks.setLock(projectId, { ...lock, groups: ['text'] });

    for (const someone of [designer, other.owner]) {
      const theirs = createLocks(db, someone);
      await expect(
        theirs.setLock(projectId, { ...lock, groups: ['size'] }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(theirs.liftLock(projectId, lock)).rejects.toMatchObject({
        code: 'access_denied',
      });
    }

    await expect(
      other.locks.setLock(other.projectId, { ...lock, groups: ['text'] }),
    ).rejects.toMatchObject({ code: 'lock_failed' });
    await expect(other.locks.listLocks(projectId)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(await createLocks(db, designer).listLocks(projectId)).toEqual([
      { ...lock, groups: ['text'] },
    ]);
  });
});
