import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  applications,
  auditEvents,
  mutationChecks,
  notes,
  pluginInstallations,
  projectPages,
  projectParts,
  user,
} from '@texivora/database/schema';
import { note, notePage } from '@texivora/notes-plugin';
import { eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { bundledNotesRelease } from '../src/services/notes';
import { createManagement, createNotes, createProjects } from './helpers';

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
      await db
        .insert(applicationGrants)
        .values({ applicationId: legacyId, userId: clientId, role: 'client' });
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

it('creates validated project types only in owned workspaces', async () => {
  const owner = createProjects(db, ownerId);

  for (const type of ['application', 'static-site', 'cms', 'api']) {
    const project = await owner.createProject(workspaceId, {
      name: `New ${type}`,
      description: '',
      type,
    });
    expect(project).toMatchObject({
      projectType: type,
      configurationRevision: 1,
    });
  }

  await expect(
    owner.createProject(workspaceId, {
      name: 'Invalid',
      description: '',
      type: 'other',
    }),
  ).rejects.toThrow();
  await expect(
    createProjects(db, clientId).createProject(workspaceId, {
      name: 'Denied',
      description: '',
      type: 'api',
    }),
  ).rejects.toThrow();
  await expect(
    createProjects(db, strangerId).createProject(workspaceId, {
      name: 'Denied',
      description: '',
      type: 'cms',
    }),
  ).rejects.toThrow();
  expect(await createProjects(db, strangerId).listProjects()).toEqual([]);
});

it('preserves notes and installs across type changes and enforces current compatibility and grants', async () => {
  const management = createManagement(db, ownerId);
  const application = await management.saveApplication(workspaceId, {
    name: 'Evolving',
    description: '',
    externalUrl: '',
  });
  const service = createNotes(db, ownerId);
  const install = await service.installNotes(application.id);
  const created = note.parse(
    await service.executeNotes(application.id, install.id, {
      kind: 'action',
      name: 'create',
      input: { title: 'Keep me', body: 'Retained' },
    }),
  );
  const owner = createProjects(db, ownerId);
  await owner.changeProjectType(application.id, 1, 'static-site');
  await expect(
    service.executeNotes(application.id, install.id, {
      kind: 'query',
      name: 'list',
      input: { limit: 20 },
    }),
  ).rejects.toThrow();
  await expect(service.installNotes(application.id)).rejects.toThrow();
  expect(
    await db.select().from(notes).where(eq(notes.id, created.id)),
  ).toHaveLength(1);
  await expect(
    owner.changeProjectType(application.id, 1, 'api'),
  ).rejects.toThrow();
  await expect(
    createProjects(db, clientId).changeProjectType(application.id, 2, 'api'),
  ).rejects.toThrow();
  await expect(
    createProjects(db, strangerId).changeProjectType(application.id, 2, 'api'),
  ).rejects.toThrow();
  await owner.changeProjectType(application.id, 2, 'api');
  const restored = notePage.parse(
    await service.executeNotes(application.id, install.id, {
      kind: 'query',
      name: 'list',
      input: { limit: 20 },
    }),
  );
  expect(restored.items).toEqual([created]);
  // Type changes archive and restore parts in place, keeping their IDs.
  const parts = await db
    .select({
      id: projectParts.id,
      kind: projectParts.kind,
      archivedAt: projectParts.archivedAt,
    })
    .from(projectParts)
    .where(eq(projectParts.applicationId, application.id));
  expect(
    parts.map((part) => ({
      kind: part.kind,
      archived: part.archivedAt !== null,
    })),
  ).toEqual(
    expect.arrayContaining([
      { kind: 'web', archived: true },
      { kind: 'backend', archived: false },
    ]),
  );
  expect(parts).toHaveLength(2);
  expect(parts.find((part) => part.kind === 'web')?.id).toBe(application.id);
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.applicationId, application.id));
  expect(
    events.filter((event) => event.operation === 'project.type_changed'),
  ).toHaveLength(2);
  expect(
    events
      .map((event) => event.operation)
      .filter((operation) => operation.startsWith('part.'))
      .sort(),
  ).toEqual(['part.archived', 'part.archived', 'part.restored']);
});

it('commits the type revision and audit atomically and rejects concurrent stale changes', async () => {
  const owner = createProjects(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Atomic',
    description: '',
    type: 'application',
  });
  await binding.exec(
    "CREATE TRIGGER reject_project_audit BEFORE INSERT ON audit_events WHEN NEW.operation = 'project.type_changed' BEGIN SELECT RAISE(ABORT, 'test audit failure'); END;",
  );

  try {
    await expect(
      owner.changeProjectType(project.id, 1, 'cms'),
    ).rejects.toThrow();
    expect(
      await db
        .select()
        .from(applications)
        .where(eq(applications.id, project.id)),
    ).toMatchObject([{ projectType: 'application', configurationRevision: 1 }]);
  } finally {
    await binding.exec('DROP TRIGGER reject_project_audit');
  }

  const results = await Promise.allSettled([
    owner.changeProjectType(project.id, 1, 'cms'),
    owner.changeProjectType(project.id, 1, 'api'),
  ]);
  expect(
    results.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(
    await db.select().from(applications).where(eq(applications.id, project.id)),
  ).toMatchObject([{ configurationRevision: 2 }]);
});

it('saves default canvas views for owned workspaces and projects, with an audit record', async () => {
  const owner = createProjects(db, ownerId);
  const management = createManagement(db, ownerId);
  const project = await owner.createProject(workspaceId, {
    name: 'Canvas views',
    description: '',
    type: 'application',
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
