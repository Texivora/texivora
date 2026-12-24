import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  pageRevisions,
  partTargets,
  projectPages,
  projectParts,
  projectReleases,
  user,
} from '@texivora/database/schema';
import {
  createPageDocument,
  pageDocumentVersion,
  placedGeometry,
} from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { createManagement, createPages, createProjects } from './helpers';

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

async function fixture() {
  const ownerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, clientId, strangerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Pages test',
    })),
  );
  const management = createManagement(db, ownerId);
  const workspace = await management.saveWorkspace({ name: 'Editor' });
  const projects = createProjects(db, ownerId);
  const project = await projects.createProject(workspace.id, {
    name: 'Application',
    description: '',
    start: 'web-app-with-backend',
  });
  const sibling = await projects.createProject(workspace.id, {
    name: 'Sibling',
    description: '',
    start: 'web-app-with-backend',
  });
  await db
    .insert(applicationGrants)
    .values({ applicationId: project.id, userId: clientId, role: 'viewer' });
  const executionId = crypto.randomUUID();

  return {
    project,
    sibling,
    ownerId,
    workspace,
    owner: createPages(db, ownerId, executionId),
    client: createPages(db, clientId),
    stranger: createPages(db, strangerId),
    projects,
    management,
    executionId,
  };
}

it('creates a starter Home with the project and returns a validated document', async () => {
  const { owner, project } = await fixture();
  expect(await owner.listPages(project.id, project.id)).toMatchObject([
    { id: project.id, name: 'Home', revision: 1 },
  ]);
  expect(
    (await owner.getPage(project.id, project.id, project.id)).document,
  ).toEqual(createPageDocument());
});

it('gives an app one Not found page, which keeps its role and never becomes Home', async () => {
  const { owner, project } = await fixture();
  const page = await owner.createPage(
    project.id,
    project.id,
    'Not found',
    'notFound',
  );
  expect(page).toMatchObject({ slug: null, document: { role: 'notFound' } });
  await expect(
    owner.createPage(project.id, project.id, 'Another', 'notFound'),
  ).rejects.toMatchObject({ code: 'page_slug_taken' });

  // Saving cannot turn it into another page, or give it an address.
  const { role: _, ...document } = page.document;
  const saved = await owner.savePage(project.id, project.id, page.id, 1, {
    name: 'Lost',
    document,
    slug: 'lost',
  });
  expect(saved.document.role).toBe('notFound');
  expect(await owner.listPages(project.id, project.id)).toMatchObject([
    { id: project.id },
    { id: page.id, slug: '_not-found' },
  ]);

  // It does not count as the page an app has to keep.
  await expect(
    owner.deletePage(project.id, project.id, project.id, 1),
  ).rejects.toThrow();
  await owner.deletePage(project.id, project.id, page.id, 2);
  await owner.createPage(project.id, project.id, 'Not found', 'notFound');
});

it('deletes pages with scope checks and an atomic audit while retaining revisions and the final page', async () => {
  const { owner, client, stranger, project, sibling, executionId } =
    await fixture();
  const page = await owner.createPage(project.id, project.id, 'Delete me');
  await expect(
    client.deletePage(project.id, project.id, page.id, 1),
  ).rejects.toThrow();
  await expect(
    stranger.deletePage(project.id, project.id, page.id, 1),
  ).rejects.toThrow();
  await expect(
    owner.deletePage(sibling.id, sibling.id, page.id, 1),
  ).rejects.toThrow();
  await expect(
    owner.deletePage(project.id, project.id, page.id, 2),
  ).rejects.toThrow();
  await owner.deletePage(project.id, project.id, page.id, 1);
  expect(
    (await owner.listPages(project.id, project.id)).map((item) => item.id),
  ).toEqual([project.id]);
  await expect(
    owner.getPage(project.id, project.id, page.id),
  ).rejects.toThrow();
  await expect(
    owner.savePage(project.id, project.id, page.id, 1, {
      name: 'Revive',
      document: page.document,
    }),
  ).rejects.toThrow();
  expect(
    await db
      .select()
      .from(pageRevisions)
      .where(eq(pageRevisions.pageId, page.id)),
  ).toHaveLength(1);
  expect(
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'page.deleted'),
        ),
      ),
  ).toMatchObject([{ executionId }]);
  await expect(
    owner.deletePage(project.id, project.id, project.id, 1),
  ).rejects.toThrow();
});

it('allows local page actions and explains sibling and deleted targets', async () => {
  const { owner, project, sibling } = await fixture();
  const page = await owner.createPage(project.id, project.id, 'Target');
  const document = createPageDocument();
  document.nodes.push({
    ...document.nodes[0]!,
    id: 'button',
    parentId: 'root',
    action: { type: 'navigate', pageId: sibling.id },
  });
  await expect(
    owner.savePage(project.id, project.id, project.id, 1, {
      name: 'Home',
      document,
    }),
  ).rejects.toMatchObject({ code: 'invalid_page_link' });
  document.nodes[1] = {
    ...document.nodes[1]!,
    action: { type: 'navigate', pageId: page.id },
  };
  const saved = await owner.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document,
  });
  expect(saved.document.nodes[1]?.action).toEqual({
    type: 'navigate',
    pageId: page.id,
  });
  await owner.deletePage(project.id, project.id, page.id, 1);
  await expect(
    owner.savePage(project.id, project.id, project.id, 2, {
      name: 'Home',
      document,
    }),
  ).rejects.toMatchObject({ code: 'invalid_page_link' });
  const { action: _removed, ...unlinked } = document.nodes[1]!;
  document.nodes[1] = unlinked;
  await expect(
    owner.savePage(project.id, project.id, project.id, 2, {
      name: 'Home',
      document,
    }),
  ).resolves.toMatchObject({ revision: 3 });
});

it('rolls back page deletion when its audit cannot commit', async () => {
  const { owner, project } = await fixture();
  const page = await owner.createPage(project.id, project.id, 'Keep me');
  await binding
    .prepare(
      "CREATE TRIGGER reject_page_delete BEFORE INSERT ON audit_events WHEN NEW.operation = 'page.deleted' BEGIN SELECT RAISE(ABORT, 'test'); END",
    )
    .run();

  try {
    await expect(
      owner.deletePage(project.id, project.id, page.id, 1),
    ).rejects.toThrow();
    expect(await owner.getPage(project.id, project.id, page.id)).toMatchObject({
      name: 'Keep me',
      revision: 1,
    });
  } finally {
    await binding.prepare('DROP TRIGGER reject_page_delete').run();
  }
});

it('creates and renames pages with immutable revisions and correlated audit', async () => {
  const { owner, project, sibling, executionId } = await fixture();
  const page = await owner.createPage(project.id, project.id, 'About');
  const saved = await owner.savePage(project.id, project.id, page.id, 1, {
    name: 'About us',
    document: page.document,
  });
  expect(saved).toMatchObject({ name: 'About us', revision: 2 });
  expect(
    (
      await db
        .select()
        .from(pageRevisions)
        .where(eq(pageRevisions.pageId, page.id))
    ).map((record) => record.name),
  ).toEqual(['About', 'About us']);
  expect(
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'page.saved'),
        ),
      ),
  ).toMatchObject([{ executionId }]);
  await expect(
    db
      .update(pageRevisions)
      .set({ name: 'Tampered' })
      .where(eq(pageRevisions.pageId, page.id)),
  ).rejects.toThrow();
  await expect(
    db.delete(pageRevisions).where(eq(pageRevisions.pageId, page.id)),
  ).rejects.toThrow();
  await expect(
    db.insert(pageRevisions).values({
      pageId: page.id,
      applicationId: sibling.id,
      revision: 3,
      name: 'Wrong scope',
      document: JSON.stringify(createPageDocument()),
    }),
  ).rejects.toThrow();
  await expect(
    db
      .update(projectPages)
      .set({ applicationId: sibling.id })
      .where(eq(projectPages.id, page.id)),
  ).rejects.toThrow();
});

it('keeps one revision for a run of autosaves, and every save made by hand', async () => {
  const { owner, ownerId, project } = await fixture();
  const page = await owner.createPage(project.id, project.id, 'About');
  let revision = 1;

  async function save(name: string, autosave: boolean) {
    const saved = await owner.savePage(
      project.id,
      project.id,
      page.id,
      revision,
      { name, document: page.document, autosave },
    );
    revision = saved.revision;
  }

  async function kept() {
    const rows = await db
      .select({ name: pageRevisions.name })
      .from(pageRevisions)
      .where(eq(pageRevisions.pageId, page.id))
      .orderBy(pageRevisions.revision);

    return rows.map((row) => row.name);
  }

  await save('One', true);
  await save('Two', true);
  await save('Three', true);
  expect(revision).toBe(4);
  // The page as it was before the run stays.
  expect(await kept()).toEqual(['About', 'Three']);
  expect(await owner.getPage(project.id, project.id, page.id)).toMatchObject({
    name: 'Three',
    revision: 4,
  });

  await save('By hand', false);
  await save('Four', true);
  expect(await kept()).toEqual(['About', 'Three', 'By hand', 'Four']);

  // A stale autosave is refused like any save, and replaces nothing.
  await expect(
    owner.savePage(project.id, project.id, page.id, 2, {
      name: 'Stale',
      document: page.document,
      autosave: true,
    }),
  ).rejects.toMatchObject({ code: 'revision_conflict' });
  expect(await kept()).toHaveLength(4);

  // What a release was published from stays.
  const [target] = await db
    .select({ id: partTargets.id })
    .from(partTargets)
    .where(eq(partTargets.partId, project.id));
  await db.insert(projectReleases).values({
    id: crypto.randomUUID(),
    applicationId: project.id,
    targetId: target!.id,
    number: 1,
    actorId: ownerId,
    rendererVersion: 1,
    pages: JSON.stringify([{ pageId: page.id, revision, slug: 'about' }]),
    size: 1,
  });
  await save('Five', true);
  expect(await kept()).toEqual(['About', 'Three', 'By hand', 'Four', 'Five']);

  // One audit event for each run.
  expect(
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'page.autosaved'),
        ),
      ),
  ).toHaveLength(3);
});

it('denies client and stranger draft reads/writes and sibling page IDs', async () => {
  const { owner, client, stranger, project, sibling } = await fixture();

  for (const denied of [client, stranger]) {
    await expect(denied.listPages(project.id, project.id)).rejects.toThrow();
    await expect(
      denied.getPage(project.id, project.id, project.id),
    ).rejects.toThrow();
    await expect(
      denied.createPage(project.id, project.id, 'Denied'),
    ).rejects.toThrow();
    await expect(
      denied.savePage(project.id, project.id, project.id, 1, {
        name: 'Denied',
        document: createPageDocument(),
      }),
    ).rejects.toThrow();
  }

  await expect(
    owner.getPage(sibling.id, sibling.id, project.id),
  ).rejects.toThrow();
  await expect(
    owner.savePage(sibling.id, sibling.id, project.id, 1, {
      name: 'Denied',
      document: createPageDocument(),
    }),
  ).rejects.toThrow();
});

it('accepts exactly one concurrent save and rejects stale revisions without an audit', async () => {
  const { owner, project } = await fixture();
  const save = () =>
    owner.savePage(project.id, project.id, project.id, 1, {
      name: 'Saved',
      document: createPageDocument(),
    });
  const results = await Promise.allSettled([save(), save()]);
  expect(
    results.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(
    (await owner.getPage(project.id, project.id, project.id)).revision,
  ).toBe(2);
  await expect(save()).rejects.toThrow('Reload');
  expect(
    await db
      .select()
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'page.saved'),
        ),
      ),
  ).toHaveLength(1);
});

it('retains drafts of an archived app and rejects reads and writes until it is restored', async () => {
  const { owner, project, projects } = await fixture();
  await owner.savePage(project.id, project.id, project.id, 1, {
    name: 'Retained',
    document: createPageDocument(),
  });
  await projects.archivePart(project.id, project.id, 1);
  await expect(
    owner.getPage(project.id, project.id, project.id),
  ).rejects.toThrow();
  await expect(
    owner.savePage(project.id, project.id, project.id, 2, {
      name: 'Denied',
      document: createPageDocument(),
    }),
  ).rejects.toThrow();
  await projects.restorePart(project.id, project.id, 2);
  expect(await owner.getPage(project.id, project.id, project.id)).toMatchObject(
    {
      name: 'Retained',
      revision: 2,
    },
  );
});

it('rejects malformed documents and deleted workspaces without changing a revision', async () => {
  const { owner, project, management, workspace } = await fixture();
  await expect(
    owner.savePage(project.id, project.id, project.id, 1, {
      name: 'Invalid',
      document: { version: 9, nodes: [] },
    }),
  ).rejects.toThrow();
  expect(
    (await owner.getPage(project.id, project.id, project.id)).revision,
  ).toBe(1);
  await management.deleteWorkspace(workspace.id);
  await expect(
    owner.getPage(project.id, project.id, project.id),
  ).rejects.toThrow();
});

it('rolls back document, revision and metadata when audit insertion fails', async () => {
  const { owner, project } = await fixture();
  await binding
    .prepare(
      "CREATE TRIGGER reject_page_audit BEFORE INSERT ON audit_events WHEN NEW.operation = 'page.saved' BEGIN SELECT RAISE(ABORT, 'test'); END",
    )
    .run();

  try {
    await expect(
      owner.savePage(project.id, project.id, project.id, 1, {
        name: 'Never saved',
        document: createPageDocument(),
      }),
    ).rejects.toThrow();
    expect(
      await owner.getPage(project.id, project.id, project.id),
    ).toMatchObject({
      name: 'Home',
      revision: 1,
    });
    expect(
      await db
        .select()
        .from(pageRevisions)
        .where(eq(pageRevisions.pageId, project.id)),
    ).toHaveLength(1);
  } finally {
    await binding.prepare('DROP TRIGGER reject_page_audit').run();
  }
});

it('reads legacy shapes without rewriting revisions and persists current geometry and units', async () => {
  const { owner, project, client, stranger, sibling } = await fixture();
  const legacy = {
    version: 1,
    nodes: [
      {
        id: 'root',
        type: 'container',
        parentId: null,
        layout: 'vertical',
        gap: 'medium',
        padding: 'small',
      },
      {
        id: 'cta',
        type: 'button',
        parentId: 'root',
        label: 'Preserved action label',
      },
    ],
  };
  const pageId = crypto.randomUUID();
  await db.insert(projectPages).values({
    id: pageId,
    applicationId: project.id,
    partId: project.id,
    name: 'Legacy page',
  });
  await db.insert(pageRevisions).values({
    pageId,
    applicationId: project.id,
    revision: 1,
    name: 'Legacy page',
    document: JSON.stringify(legacy),
  });
  const page = await owner.getPage(project.id, project.id, pageId);
  expect(page.document.version).toBe(pageDocumentVersion);
  expect(page.conversionNotes).toEqual([]);
  expect(page.document.nodes[1]).toMatchObject({
    type: 'rectangle',
    text: 'Preserved action label',
  });
  const document = createPageDocument();
  document.nodes.push({
    id: 'circle',
    type: 'circle',
    parentId: 'root',
    ...placedGeometry({ x: 137, y: 241, width: 200, height: 200 }),
  });
  await owner.savePage(project.id, project.id, pageId, 1, {
    name: page.name,
    document,
  });
  expect(
    (await owner.getPage(project.id, project.id, pageId)).document,
  ).toEqual(document);
  const revisions = await db
    .select()
    .from(pageRevisions)
    .where(eq(pageRevisions.pageId, pageId));
  expect(
    JSON.parse(revisions.find((record) => record.revision === 1)!.document),
  ).toEqual(legacy);
  expect(
    JSON.parse(revisions.find((record) => record.revision === 2)!.document),
  ).toEqual(document);
  await expect(
    client.savePage(project.id, project.id, pageId, 2, {
      name: 'Denied',
      document,
    }),
  ).rejects.toThrow();
  await expect(
    stranger.getPage(project.id, project.id, pageId),
  ).rejects.toThrow();
  await expect(
    owner.savePage(sibling.id, sibling.id, pageId, 2, {
      name: 'Sibling',
      document,
    }),
  ).rejects.toThrow();
});

it('converts a stored version 3 page on read and reports what it could not keep', async () => {
  const { owner, project } = await fixture();
  const rectangle = {
    type: 'rectangle',
    layout: 'free',
    gap: { value: 0, unit: 'px' },
    padding: { value: 0, unit: 'px' },
    text: '',
  };
  const positioned = {
    version: 3,
    nodes: [
      {
        ...rectangle,
        id: 'root',
        parentId: null,
        x: 0,
        y: 0,
        width: { value: 1200, unit: 'px' },
        height: { value: 800, unit: 'px' },
        sizing: 'content',
      },
      {
        ...rectangle,
        id: 'card',
        parentId: 'root',
        x: 40,
        y: 60,
        width: { value: 50, unit: 'vw' },
        height: { value: 200, unit: 'px' },
        action: { type: 'url', url: '#missing' },
      },
    ],
  };
  const pageId = crypto.randomUUID();
  await db.insert(projectPages).values({
    id: pageId,
    applicationId: project.id,
    partId: project.id,
    name: 'Version 3',
  });
  await db.insert(pageRevisions).values({
    pageId,
    applicationId: project.id,
    revision: 1,
    name: 'Version 3',
    document: JSON.stringify(positioned),
  });

  const page = await owner.getPage(project.id, project.id, pageId);

  expect(page.document.version).toBe(pageDocumentVersion);
  expect(page.document.nodes[1]).toMatchObject({
    position: { x: 40, y: 60 },
    width: { mode: 'fixed', value: 600 },
  });
  expect(page.document.nodes[1]!.action).toBeUndefined();
  expect(page.conversionNotes).toEqual([
    { nodeId: 'card', kind: 'viewportLength' },
    { nodeId: 'card', kind: 'droppedLink' },
  ]);
  expect(
    JSON.parse(
      (
        await db
          .select({ document: pageRevisions.document })
          .from(pageRevisions)
          .where(eq(pageRevisions.pageId, pageId))
      )[0]!.document,
    ),
  ).toEqual(positioned);
});

it('keeps pages inside one active app part of the project', async () => {
  const { owner, project, sibling, projects } = await fixture();
  const document = createPageDocument();
  const [backend = { id: '' }] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, project.id),
        eq(projectParts.kind, 'backend'),
      ),
    );
  expect(backend.id).not.toBe('');

  // Another project's app and a part that is not an app hold no pages.
  await expect(owner.listPages(project.id, sibling.id)).rejects.toThrow();
  await expect(
    owner.getPage(project.id, sibling.id, sibling.id),
  ).rejects.toThrow();
  await expect(owner.listPages(project.id, backend.id)).rejects.toThrow();
  await expect(
    db.insert(projectPages).values({
      id: crypto.randomUUID(),
      applicationId: project.id,
      partId: backend.id,
      name: 'Backend page',
    }),
  ).rejects.toThrow();

  // A second app keeps its own pages and slugs.
  const mobile = crypto.randomUUID();
  await db.insert(projectParts).values({
    id: mobile,
    applicationId: project.id,
    kind: 'mobile',
    name: 'Mobile',
  });
  const about = await owner.createPage(project.id, project.id, 'About');
  const mobileAbout = await owner.createPage(project.id, mobile, 'About');
  await owner.savePage(project.id, project.id, about.id, 1, {
    name: 'About',
    slug: 'about',
    document,
  });
  await owner.savePage(project.id, mobile, mobileAbout.id, 1, {
    name: 'About',
    slug: 'about',
    document,
  });
  expect(
    (await owner.listPages(project.id, mobile)).map((page) => page.id),
  ).toEqual([mobileAbout.id]);
  await expect(owner.getPage(project.id, mobile, about.id)).rejects.toThrow();
  await expect(
    owner.savePage(project.id, mobile, about.id, 2, {
      name: 'Moved',
      document,
    }),
  ).rejects.toThrow();
  await expect(
    owner.deletePage(project.id, mobile, about.id, 2),
  ).rejects.toThrow();
  expect((await owner.getPage(project.id, project.id, about.id)).name).toBe(
    'About',
  );

  // Archiving the Web app closes its pages and leaves the other app open.
  await projects.archivePart(project.id, project.id, 1);
  await expect(owner.listPages(project.id, project.id)).rejects.toThrow();
  expect(await owner.listPages(project.id, mobile)).toHaveLength(1);
});
