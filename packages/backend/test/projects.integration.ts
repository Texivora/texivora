import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applications,
  auditEvents,
  mutationChecks,
  partTargets,
  pluginInstallations,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import {
  BackendExistsError,
  LastPartError,
  PartConflictError,
  pageFrame,
} from '@texivora/kernel';
import { note, notePage } from '@texivora/notes-plugin';
import { notes } from '@texivora/notes-plugin/tables';
import { and, eq, isNull } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { bundledNotesRelease } from '../src/services/notes';
import {
  createManagement,
  createNotes,
  createPages,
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
const ownerId = crypto.randomUUID();
const clientId = crypto.randomUUID();
const strangerId = crypto.randomUUID();
const legacyId = crypto.randomUUID();
const workspaceId = crypto.randomUUID();
const legacyInstallationId = crypto.randomUUID();
const legacyNoteId = crypto.randomUUID();

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    if (filename.startsWith('0006')) {
      await db.insert(user).values(
        [ownerId, clientId, strangerId].map((id) => ({
          id,
          email: `${id}@example.test`,
          name: 'Project test',
          emailVerified: false,
        })),
      );
      await binding
        .prepare('INSERT INTO workspaces (id, owner_id, name) VALUES (?, ?, ?)')
        .bind(workspaceId, ownerId, 'Legacy')
        .run();
      await binding
        .prepare(
          'INSERT INTO applications (id, workspace_id, name) VALUES (?, ?, ?)',
        )
        .bind(legacyId, workspaceId, 'Legacy project')
        .run();
      // Grants were for clients before migration 0020 gave them roles.
      await binding
        .prepare(
          'INSERT INTO application_grants (application_id, user_id, role) VALUES (?, ?, ?)',
        )
        .bind(legacyId, clientId, 'client')
        .run();
      await db.insert(pluginInstallations).values({
        id: legacyInstallationId,
        applicationId: legacyId,
        pluginId: bundledNotesRelease.pluginId,
        releaseVersion: bundledNotesRelease.version,
        artifactDigest: bundledNotesRelease.artifactDigest,
        allowRead: true,
        allowWrite: true,
      });
      await db.insert(notes).values({
        id: legacyNoteId,
        applicationId: legacyId,
        installationId: legacyInstallationId,
        title: 'Before migration',
        body: 'Preserve this content',
        createdAt: 1,
      });
    }

    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});

afterAll(async () => {
  try {
    expect(await db.select().from(mutationChecks)).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});

it('migrates existing application identities and grants without rebuilding tables', async () => {
  expect(
    await db
      .select()
      .from(projectPages)
      .where(eq(projectPages.applicationId, legacyId)),
  ).toMatchObject([{ id: legacyId, name: 'Home', revision: 1 }]);
  const projects = await createProjects(db, clientId).listProjects();
  expect(projects).toMatchObject([
    {
      id: legacyId,
      name: 'Legacy project',
      type: 'application',
      configurationRevision: 1,
    },
  ]);
  expect(
    notePage.parse(
      await createNotes(db, clientId).executeNotes(
        legacyId,
        legacyInstallationId,
        { kind: 'query', name: 'list', input: { limit: 20 } },
      ),
    ).items,
  ).toMatchObject([
    {
      id: legacyNoteId,
      title: 'Before migration',
      body: 'Preserve this content',
      revision: 1,
    },
  ]);
  await expect(
    binding
      .prepare('UPDATE applications SET workspace_id = ? WHERE id = ?')
      .bind(crypto.randomUUID(), legacyId)
      .run(),
  ).rejects.toThrow();
});

async function openParts(projectId: string) {
  return (
    await db
      .select({ id: projectParts.id, kind: projectParts.kind })
      .from(projectParts)
      .where(
        and(
          eq(projectParts.applicationId, projectId),
          isNull(projectParts.archivedAt),
        ),
      )
  ).sort((first, second) => first.kind.localeCompare(second.kind));
}

it('creates projects from starting points only in owned workspaces', async () => {
  const owner = createProjects(db, ownerId);
  const expected = {
    website: ['web'],
    'web-app-with-backend': ['backend', 'web'],
    'mobile-app': ['backend', 'mobile'],
    backend: ['backend'],
    blank: ['web'],
  };

  for (const [start, kinds] of Object.entries(expected)) {
    const project = await owner.createProject(workspaceId, {
      name: `New ${start}`,
      description: '',
      start,
    });
    expect((await openParts(project.id)).map((part) => part.kind)).toEqual(
      kinds,
    );
  }

  // A Mobile app starts with a Home page in the phone frame.
  const mobile = await owner.createProject(workspaceId, {
    name: 'Phone first',
    description: '',
    start: 'mobile-app',
  });
  const app = (await openParts(mobile.id)).find(
    (part) => part.kind === 'mobile',
  )!;
  const pages = createPages(db, ownerId);
  const [home] = await pages.listPages(mobile.id, app.id);
  expect(home).toMatchObject({ name: 'Home' });
  expect(
    pageFrame((await pages.getPage(mobile.id, app.id, home!.id)).document),
  ).toBe('phone');

  await expect(
    owner.createProject(workspaceId, {
      name: 'Invalid',
      description: '',
      start: 'other',
    }),
  ).rejects.toThrow();
  await expect(
    createProjects(db, clientId).createProject(workspaceId, {
      name: 'Denied',
      description: '',
      start: 'backend',
    }),
  ).rejects.toThrow();
  await expect(
    createProjects(db, strangerId).createProject(workspaceId, {
      name: 'Denied',
      description: '',
      start: 'website',
    }),
  ).rejects.toThrow();
  expect(await createProjects(db, strangerId).listProjects()).toEqual([]);
});

it('adds, archives and restores parts, keeping one Backend and its notes', async () => {
  const owner = createProjects(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Growing',
    description: '',
    start: 'website',
  });
  const service = createNotes(db, ownerId);

  // Notes needs a Backend, which a website does not start with.
  await expect(service.installNotes(project.id)).rejects.toThrow();
  const backend = await owner.addPart(project.id, { kind: 'backend' });
  expect(backend).toMatchObject({ kind: 'backend', name: 'Backend' });
  await expect(owner.addPart(project.id, { kind: 'backend' })).rejects.toThrow(
    BackendExistsError,
  );
  const install = await service.installNotes(project.id);
  const created = note.parse(
    await service.executeNotes(project.id, install.id, {
      kind: 'action',
      name: 'create',
      input: { title: 'Keep me', body: 'Retained' },
    }),
  );

  await owner.archivePart(project.id, backend.id, backend.revision);
  await expect(
    service.executeNotes(project.id, install.id, {
      kind: 'query',
      name: 'list',
      input: { limit: 20 },
    }),
  ).rejects.toThrow();
  // Adding a Backend again brings back the archived one with its data.
  const restored = await owner.addPart(project.id, { kind: 'backend' });
  expect(restored).toMatchObject({ id: backend.id, revision: 3 });
  expect(
    notePage.parse(
      await service.executeNotes(project.id, install.id, {
        kind: 'query',
        name: 'list',
        input: { limit: 20 },
      }),
    ).items,
  ).toEqual([created]);

  // A second Web app gets its own Home page and site target.
  const admin = await owner.addPart(project.id, {
    kind: 'web',
    name: 'Admin site',
  });
  expect(admin).toMatchObject({ kind: 'web', name: 'Admin site' });
  expect(
    await createPages(db, ownerId).listPages(project.id, admin.id),
  ).toMatchObject([{ name: 'Home' }]);
  expect(
    await db
      .select({ platform: partTargets.platform })
      .from(partTargets)
      .where(eq(partTargets.partId, admin.id)),
  ).toEqual([{ platform: 'site' }]);
  expect(
    await owner.renamePart(project.id, admin.id, 1, 'Admin'),
  ).toMatchObject({ name: 'Admin', revision: 2 });
  await expect(
    owner.renamePart(project.id, admin.id, 1, 'Stale'),
  ).rejects.toThrow(PartConflictError);
  await expect(
    owner.addPart(project.id, { kind: 'content' }),
  ).rejects.toThrow();

  // Members other than owners change nothing.
  await expect(
    createProjects(db, clientId).addPart(project.id, { kind: 'mobile' }),
  ).rejects.toThrow();
  await expect(
    createProjects(db, strangerId).archivePart(project.id, admin.id, 2),
  ).rejects.toThrow();

  const events = await db
    .select({ operation: auditEvents.operation })
    .from(auditEvents)
    .where(eq(auditEvents.applicationId, project.id));
  expect(
    events
      .map((event) => event.operation)
      .filter((operation) => operation.startsWith('part.'))
      .sort(),
  ).toEqual([
    'part.added',
    'part.added',
    'part.archived',
    'part.renamed',
    'part.restored',
  ]);
});

it('keeps one open part and rejects stale or concurrent archives', async () => {
  const owner = createProjects(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Last part',
    description: '',
    start: 'website',
  });

  await expect(owner.archivePart(project.id, project.id, 1)).rejects.toThrow(
    LastPartError,
  );
  const mobile = await owner.addPart(project.id, { kind: 'mobile' });
  await expect(owner.archivePart(project.id, project.id, 2)).rejects.toThrow(
    PartConflictError,
  );

  // Only one of two archives can leave the project with an open part.
  const results = await Promise.allSettled([
    owner.archivePart(project.id, project.id, 1),
    owner.archivePart(project.id, mobile.id, 1),
  ]);
  expect(
    results.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(await openParts(project.id)).toHaveLength(1);
});

it('saves default canvas views for owned workspaces and projects, with an audit record', async () => {
  const owner = createProjects(db, ownerId);
  const management = createManagement(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Canvas views',
    description: '',
    start: 'web-app-with-backend',
  });

  await management.setCanvasView(workspaceId, 'split');
  await owner.setCanvasView(project.id, 'overview');
  expect(
    (await management.listWorkspaces()).find(
      (workspace) => workspace.id === workspaceId,
    ),
  ).toMatchObject({ canvasView: 'split' });
  expect(
    (await owner.listProjects()).find((item) => item.id === project.id),
  ).toMatchObject({ canvasView: 'overview' });

  await owner.setCanvasView(project.id, null);
  expect(
    (await owner.listProjects()).find((item) => item.id === project.id),
  ).toMatchObject({ canvasView: null });
  await expect(
    createProjects(db, clientId).setCanvasView(legacyId, 'split'),
  ).rejects.toThrow();
  await expect(
    createManagement(db, strangerId).setCanvasView(workspaceId, 'page'),
  ).rejects.toThrow();
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.applicationId, project.id)),
  ).toEqual(
    expect.arrayContaining([{ operation: 'project.canvas_view_changed' }]),
  );
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.operation, 'workspace.canvas_view_changed')),
  ).toHaveLength(1);
});

it('saves where links open for owned workspaces and projects, with an audit record', async () => {
  const owner = createProjects(db, ownerId);
  const management = createManagement(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Link targets',
    description: '',
    start: 'website',
  });
  expect(
    (await owner.listProjects()).find((item) => item.id === project.id),
  ).toMatchObject({ linkTarget: null });

  await management.setLinkTarget(workspaceId, 'new');
  await owner.setLinkTarget(project.id, 'current');
  expect(
    (await management.listWorkspaces()).find(
      (workspace) => workspace.id === workspaceId,
    ),
  ).toMatchObject({ linkTarget: 'new' });
  // A client the project is shared with cannot list the workspace, so its
  // choice comes with each project.
  expect(
    (await createProjects(db, clientId).listProjects()).find(
      (item) => item.id === legacyId,
    ),
  ).toMatchObject({
    linkTarget: null,
    workspaceLinkTarget: 'new',
    // Migration 0020 turned the legacy client grant into a viewer.
    role: 'viewer',
  });
  expect(
    (await createManagement(db, clientId).listWorkspaces()).map(
      (workspace) => workspace.id,
    ),
  ).not.toContain(workspaceId);
  expect(
    (await owner.listProjects()).find((item) => item.id === project.id),
  ).toMatchObject({ linkTarget: 'current' });

  await owner.setLinkTarget(project.id, null);
  await management.setLinkTarget(workspaceId, null);
  expect(
    (await owner.listProjects()).find((item) => item.id === project.id),
  ).toMatchObject({ linkTarget: null });
  await expect(
    createProjects(db, clientId).setLinkTarget(legacyId, 'new'),
  ).rejects.toThrow();
  await expect(
    createManagement(db, strangerId).setLinkTarget(workspaceId, 'new'),
  ).rejects.toThrow();
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.applicationId, project.id)),
  ).toEqual(
    expect.arrayContaining([{ operation: 'project.link_target_changed' }]),
  );
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(eq(auditEvents.operation, 'workspace.link_target_changed')),
  ).toHaveLength(2);
});

it('copies a web app into a mobile app with its pages linked to each other', async () => {
  const owner = createProjects(db, ownerId);
  const pages = createPages(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Copied app',
    description: '',
    start: 'website',
  });
  const about = await pages.createPage(project.id, project.id, 'About');
  const home = await pages.getPage(project.id, project.id, project.id);
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    slug: 'home',
    document: {
      ...home.document,
      nodes: [
        ...home.document.nodes,
        {
          id: 'link',
          parentId: home.document.nodes[0]!.id,
          type: 'text',
          text: 'About us',
          variant: 'paragraph',
          width: { mode: 'fill' },
          height: { mode: 'hug' },
          action: { type: 'navigate', pageId: about.id },
        },
      ],
    },
  });

  await expect(
    createProjects(db, clientId).copyPart(project.id, {
      sourcePartId: project.id,
      kind: 'mobile',
    }),
  ).rejects.toThrow();
  await expect(
    owner.copyPart(project.id, { sourcePartId: legacyId, kind: 'mobile' }),
  ).rejects.toThrow();

  const { part, notes } = await owner.copyPart(project.id, {
    sourcePartId: project.id,
    kind: 'mobile',
  });

  expect(part).toMatchObject({ kind: 'mobile', name: 'Mobile app' });
  expect(notes).toEqual([]);
  // The copies keep the source app's order, names and slugs.
  const copies = await pages.listPages(project.id, part.id);
  const sources = await pages.listPages(project.id, project.id);
  expect(copies.map((page) => [page.name, page.slug])).toEqual(
    sources.map((page) => [page.name, page.slug]),
  );
  expect(copies.map((page) => page.slug).sort()).toEqual(['home', null]);
  const copiedHomeId = copies.find((page) => page.name === 'Home')!.id;
  const copiedAboutId = copies.find((page) => page.name === 'About')!.id;
  const copiedHome = await pages.getPage(project.id, part.id, copiedHomeId);
  expect(pageFrame(copiedHome.document)).toBe('phone');
  expect(
    copiedHome.document.nodes.find((node) => node.id === 'link')!.action,
  ).toEqual({ type: 'navigate', pageId: copiedAboutId });
  // The original keeps its own pages, and the copy gets no site target.
  expect(
    (
      await pages.getPage(project.id, project.id, project.id)
    ).document.nodes.find((node) => node.id === 'link')!.action,
  ).toEqual({ type: 'navigate', pageId: about.id });
  expect(
    await db.select().from(partTargets).where(eq(partTargets.partId, part.id)),
  ).toEqual([]);
  expect(
    await db
      .select({ operation: auditEvents.operation })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, project.id),
          eq(auditEvents.operation, 'part.copied'),
        ),
      ),
  ).toHaveLength(1);
});

it('refuses to copy an app from a project the owner does not own', async () => {
  const owner = createProjects(db, ownerId);
  const ownProject = await owner.createProject(workspaceId, {
    name: 'Copy target',
    description: '',
    start: 'website',
  });
  const strangerWorkspace = await createManagement(
    db,
    strangerId,
  ).saveWorkspace({ name: 'Another owner' });
  const strangerProject = await createProjects(db, strangerId).createProject(
    strangerWorkspace.id,
    { name: 'Not yours', description: '', start: 'website' },
  );
  const parts = async () =>
    db
      .select()
      .from(projectParts)
      .where(eq(projectParts.applicationId, ownProject.id));
  const before = await parts();

  // The source app belongs to another owner's workspace.
  await expect(
    owner.copyPart(ownProject.id, {
      sourcePartId: strangerProject.id,
      kind: 'mobile',
    }),
  ).rejects.toMatchObject({ code: 'access_denied' });
  // Nor can that owner copy into a project they do not own.
  await expect(
    createProjects(db, strangerId).copyPart(ownProject.id, {
      sourcePartId: ownProject.id,
      kind: 'mobile',
    }),
  ).rejects.toMatchObject({ code: 'access_denied' });
  expect(await parts()).toEqual(before);
});

it('creates nothing when a copied page would outgrow the page size limit', async () => {
  const owner = createProjects(db, ownerId);
  const pages = createPages(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Large page',
    description: '',
    start: 'website',
  });
  const home = await pages.getPage(project.id, project.id, project.id);
  const root = home.document.nodes[0]!;
  // Wide text phones draw filling the screen, so the copy needs an override
  // for each to stay wide on desktops.
  const withText = (length: number) => ({
    ...home.document,
    nodes: [
      root,
      ...Array.from({ length: 99 }, (_, index) => ({
        id: `text-${index}`,
        parentId: root.id,
        type: 'text' as const,
        text: 'x'.repeat(length),
        variant: 'paragraph' as const,
        width: { mode: 'fixed' as const, value: 900 },
        height: { mode: 'hug' as const },
      })),
    ],
  });
  let length = 1000;

  while (JSON.stringify(withText(length + 10)).length < 129000) {
    length += 10;
  }

  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document: withText(length),
  });
  await expect(
    owner.copyPart(project.id, { sourcePartId: project.id, kind: 'mobile' }),
  ).rejects.toMatchObject({ _tag: 'InvalidInputError' });
  expect(
    await db
      .select()
      .from(projectParts)
      .where(eq(projectParts.applicationId, project.id)),
  ).toHaveLength(1);
});
