import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  mutationChecks,
  notes,
  pluginInstallations,
  user,
} from '@texivora/database/schema';
import { note, notePage } from '@texivora/notes-plugin';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { createPrivateBackend } from '../src/private';
import { bundledNotesRelease } from '../src/services/notes';
import { createManagement, createNotes, createPlugins } from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['WORKSPACE_IMAGES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const { db } = createDatabase(binding);

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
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

async function fixture() {
  const ownerId = crypto.randomUUID();
  const clientId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, clientId, strangerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Test',
      emailVerified: false,
    })),
  );
  const management = createManagement(db, ownerId);
  const workspace = await management.saveWorkspace({ name: 'Notes test' });
  const application = await management.saveApplication(workspace.id, {
    name: 'Notes',
    description: '',
    externalUrl: '',
  });
  const sibling = await management.saveApplication(workspace.id, {
    name: 'Sibling',
    description: '',
    externalUrl: '',
  });
  await db.insert(applicationGrants).values({
    applicationId: application.id,
    userId: clientId,
    role: 'client',
  });
  const executionId = crypto.randomUUID();
  const owner = createNotes(db, ownerId, executionId);
  const installation = await owner.installNotes(application.id);

  function execute(request: unknown) {
    return owner.executeNotes(application.id, installation.id, request);
  }

  return {
    ownerId,
    clientId,
    strangerId,
    application,
    sibling,
    installation,
    owner,
    execute,
    executionId,
  };
}

function createRequest(title = 'Note') {
  return { kind: 'action', name: 'create', input: { title, body: 'Content' } };
}

const listRequest = { kind: 'query', name: 'list', input: { limit: 20 } };

it('pins the exact bundled source snapshot', async () => {
  const source = (
    await readFile(
      new URL('../../../plugins/notes/src/index.ts', import.meta.url),
      'utf8',
    )
  ).replaceAll('\r\n', '\n');
  expect(`sha256:${createHash('sha256').update(source).digest('hex')}`).toBe(
    bundledNotesRelease.artifactDigest,
  );
});

it('discovers only built-ins for owners and verifies current installation state', async () => {
  const f = await fixture();
  const owner = createPlugins(db, f.ownerId);
  const client = createPlugins(db, f.clientId);
  const catalog = await owner.listPlugins(f.application.id);
  expect(catalog.available.map((item) => item.pluginId)).toEqual([
    bundledNotesRelease.pluginId,
  ]);
  expect(catalog.canManage).toBe(true);
  expect(catalog.installed[0]).toMatchObject({
    id: f.installation.id,
    status: 'ready',
    canRead: true,
    canWrite: true,
  });
  const shared = await client.listPlugins(f.application.id);
  expect(shared.available).toEqual([]);
  expect(shared.installed[0]).toMatchObject({
    status: 'ready',
    canRead: true,
    canWrite: false,
  });
  await expect(client.listPlugins(f.sibling.id)).rejects.toThrow();
  await expect(
    createPlugins(db, f.strangerId).listPlugins(f.application.id),
  ).rejects.toThrow();
  const input = {
    applicationId: f.sibling.id,
    pluginId: bundledNotesRelease.pluginId,
    version: bundledNotesRelease.version,
    artifactDigest: bundledNotesRelease.artifactDigest,
  };
  await expect(
    owner.installPlugin({ ...input, artifactDigest: 'forged' }),
  ).rejects.toThrow();
  await expect(
    owner.installPlugin({ ...input, version: '99.0.0' }),
  ).rejects.toThrow();
  await expect(client.installPlugin(input)).rejects.toThrow();
  const installed = await owner.installPlugin(input);
  expect((await owner.listPlugins(f.sibling.id)).installed[0]).toMatchObject({
    id: installed.id,
    status: 'ready',
  });
  await db
    .update(pluginInstallations)
    .set({ enabled: false })
    .where(eq(pluginInstallations.id, installed.id));
  expect((await owner.listPlugins(f.sibling.id)).installed[0]).toMatchObject({
    status: 'disabled',
    canRead: false,
    canWrite: false,
  });
  await db
    .update(pluginInstallations)
    .set({ enabled: true, artifactDigest: 'missing' })
    .where(eq(pluginInstallations.id, installed.id));
  expect((await owner.listPlugins(f.sibling.id)).installed[0]).toMatchObject({
    status: 'unavailable',
    canRead: false,
    canWrite: false,
  });
  await db
    .delete(applicationGrants)
    .where(eq(applicationGrants.userId, f.clientId));
  await expect(client.listPlugins(f.application.id)).rejects.toThrow();
});

it('persists validated notes, isolates installations, and correlates audit records', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest(' Trimmed ')));
  expect(created).toMatchObject({
    title: 'Trimmed',
    body: 'Content',
    revision: 1,
  });
  expect(notePage.parse(await f.execute(listRequest)).items).toEqual([created]);
  const second = await f.owner.installNotes(f.application.id);
  expect(
    notePage.parse(
      await f.owner.executeNotes(f.application.id, second.id, listRequest),
    ).items,
  ).toEqual([]);
  await expect(
    f.owner.executeNotes(f.sibling.id, f.installation.id, listRequest),
  ).rejects.toThrow();
  await expect(
    f.owner.executeNotes(f.application.id, second.id, {
      kind: 'action',
      name: 'update',
      input: { id: created.id, expectedRevision: 1, title: 'Stolen', body: '' },
    }),
  ).rejects.toThrow();
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.executionId, f.executionId));
  expect(events.map((event) => event.operation)).toEqual([
    'plugin.installed',
    'note.created',
    'plugin.installed',
  ]);
  expect(
    events.every(
      (event) =>
        event.applicationId === f.application.id && event.actorId === f.ownerId,
    ),
  ).toBe(true);
});

it('allows current clients to read only and enforces revocation and tenant isolation', async () => {
  const f = await fixture();
  await f.execute(createRequest());
  const client = createNotes(db, f.clientId);
  expect(
    notePage.parse(
      await client.executeNotes(
        f.application.id,
        f.installation.id,
        listRequest,
      ),
    ).items,
  ).toHaveLength(1);
  await expect(
    client.executeNotes(f.application.id, f.installation.id, createRequest()),
  ).rejects.toThrow();
  await expect(client.installNotes(f.application.id)).rejects.toThrow();
  await expect(
    createNotes(db, f.strangerId).executeNotes(
      f.application.id,
      f.installation.id,
      listRequest,
    ),
  ).rejects.toThrow();
  await db
    .delete(applicationGrants)
    .where(eq(applicationGrants.userId, f.clientId));
  await expect(
    client.executeNotes(f.application.id, f.installation.id, listRequest),
  ).rejects.toThrow();
  const other = await fixture();
  await expect(
    other.owner.executeNotes(f.application.id, f.installation.id, listRequest),
  ).rejects.toThrow();
});

it('rechecks disabled releases, missing implementations and capability grants', async () => {
  const f = await fixture();

  for (const value of [
    { enabled: false },
    { releaseVersion: '99.0.0' },
    { artifactDigest: 'tampered' },
    { pluginId: 'other' },
  ]) {
    // Plugin identity is immutable, so use a separate unavailable installation for that case.
    if ('pluginId' in value) {
      const id = crypto.randomUUID();
      await db
        .insert(pluginInstallations)
        .values({ ...f.installation, id, pluginId: value.pluginId });
      await expect(
        f.owner.executeNotes(f.application.id, id, listRequest),
      ).rejects.toThrow();
    } else {
      await db
        .update(pluginInstallations)
        .set(value)
        .where(eq(pluginInstallations.id, f.installation.id));
      await expect(f.execute(listRequest)).rejects.toThrow();
      await db
        .update(pluginInstallations)
        .set(f.installation)
        .where(eq(pluginInstallations.id, f.installation.id));
    }
  }

  await db
    .update(pluginInstallations)
    .set({ allowWrite: false })
    .where(eq(pluginInstallations.id, f.installation.id));
  await expect(f.execute(createRequest())).rejects.toThrow();
  await db
    .update(pluginInstallations)
    .set({ allowRead: false })
    .where(eq(pluginInstallations.id, f.installation.id));
  await expect(f.execute(listRequest)).rejects.toThrow();
});

it('rejects stale and concurrent updates without extra writes or audit events', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest()));
  const request = {
    kind: 'action',
    name: 'update',
    input: {
      id: created.id,
      expectedRevision: 1,
      title: 'Updated',
      body: 'Changed',
    },
  };
  const results = await Promise.allSettled([
    f.execute(request),
    f.execute(request),
  ]);
  expect(
    results.filter((result) => result.status === 'fulfilled'),
  ).toHaveLength(1);
  expect(results.filter((result) => result.status === 'rejected')).toHaveLength(
    1,
  );
  await expect(f.execute(request)).rejects.toThrow();
  expect(notePage.parse(await f.execute(listRequest)).items[0]).toMatchObject({
    revision: 2,
    title: 'Updated',
  });
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.executionId, f.executionId));
  expect(events.map((event) => event.operation)).toEqual([
    'plugin.installed',
    'note.created',
    'note.updated',
  ]);
});

it('rolls back note writes and revisions when audit insertion fails', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest()));
  await db.run(
    sql`CREATE TRIGGER test_notes_audit_failure BEFORE INSERT ON audit_events WHEN NEW.operation IN ('note.created', 'note.updated') BEGIN SELECT RAISE(ABORT, 'test_notes_audit_failure'); END`,
  );

  try {
    await expect(f.execute(createRequest('Rejected'))).rejects.toThrow();
    await expect(
      f.execute({
        kind: 'action',
        name: 'update',
        input: {
          id: created.id,
          expectedRevision: 1,
          title: 'Rejected',
          body: '',
        },
      }),
    ).rejects.toThrow();
    expect(notePage.parse(await f.execute(listRequest)).items).toEqual([
      created,
    ]);
  } finally {
    await db.run(sql`DROP TRIGGER test_notes_audit_failure`);
  }
});

it('paginates deterministically across equal timestamps and rejects forged input', async () => {
  const f = await fixture();
  await db.insert(notes).values(
    ['a', 'b', 'c'].map((id) => ({
      id: `${f.installation.id}-${id}`,
      applicationId: f.application.id,
      installationId: f.installation.id,
      title: id,
      body: '',
      createdAt: 1,
    })),
  );
  const first = notePage.parse(
    await f.execute({ kind: 'query', name: 'list', input: { limit: 2 } }),
  );
  const second = notePage.parse(
    await f.execute({
      kind: 'query',
      name: 'list',
      input: { limit: 2, cursor: first.nextCursor },
    }),
  );
  expect([...first.items, ...second.items].map((item) => item.title)).toEqual([
    'a',
    'b',
    'c',
  ]);
  expect(second.nextCursor).toBeUndefined();
  await expect(
    f.execute({
      kind: 'query',
      name: 'list',
      input: { limit: 2, cursor: 'invalid' },
    }),
  ).rejects.toThrow();
  await expect(
    f.execute({
      kind: 'action',
      name: 'create',
      input: { title: 'Forged', body: '', applicationId: f.sibling.id },
    }),
  ).rejects.toThrow();
});

it('enforces database scope constraints and immutable identities', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest()));
  await expect(
    db.insert(notes).values({
      id: crypto.randomUUID(),
      applicationId: f.sibling.id,
      installationId: f.installation.id,
      title: 'Wrong scope',
      body: '',
      createdAt: 1,
    }),
  ).rejects.toThrow();
  await expect(
    db
      .update(notes)
      .set({ applicationId: f.sibling.id })
      .where(eq(notes.id, created.id)),
  ).rejects.toThrow();
  await expect(
    db
      .update(pluginInstallations)
      .set({ pluginId: 'replacement' })
      .where(eq(pluginInstallations.id, f.installation.id)),
  ).rejects.toThrow();
});

it('executes the typed private transport with identity derived from a real session', async () => {
  const origin = 'http://localhost:3000';
  const environment = {
    DB: binding,
    WORKSPACE_IMAGES: (await runtime.getR2Bucket(
      'WORKSPACE_IMAGES',
    )) as unknown as R2Bucket,
    BETTER_AUTH_SECRET: crypto.randomUUID(),
    BETTER_AUTH_URL: origin,
  };
  const backend = createPrivateBackend(environment);
  const response = await backend.handleAuth(
    new Request(`${origin}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Owner',
        email: 'notes-transport@example.test',
        password: 'a-long-test-password',
      }),
    }),
  );
  expect(response.status).toBe(200);
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const operations = backend.operations({
    headers: new Headers({ cookie }),
    executionId: crypto.randomUUID(),
  });
  const workspace = await operations.workspaces.save({
    value: { name: 'Transport' },
  });
  const application = await operations.applications.save({
    workspaceId: workspace.id,
    value: { name: 'Transport', description: '', externalUrl: '' },
  });
  const catalog = await operations.plugins.list({
    applicationId: application.id,
  });
  expect(catalog.available).toHaveLength(1);
  const plugin = catalog.available[0]!;
  const installInput = {
    applicationId: application.id,
    pluginId: plugin.pluginId,
    version: plugin.version,
    artifactDigest: plugin.artifactDigest,
    permissions: { read: true, write: true },
  };
  const invalidInput = {
    ...installInput,
    permissions: { read: true, write: false },
  };
  // @ts-expect-error An invalid untyped transport request must also fail at runtime.
  await expect(operations.plugins.install(invalidInput)).rejects.toThrow(
    'Invalid request input.',
  );
  const installation = await operations.plugins.install({
    ...installInput,
    permissions: { read: true, write: true },
  });
  const scope = {
    applicationId: application.id,
    installationId: installation.id,
  };
  const created = await operations.notes.create({
    ...scope,
    value: { title: 'Transport', body: '' },
  });
  const updated = await operations.notes.update({
    ...scope,
    value: {
      id: created.id,
      expectedRevision: created.revision,
      title: 'Updated',
      body: 'Saved',
    },
  });
  expect(
    await operations.notes.list({ ...scope, value: { limit: 20 } }),
  ).toEqual({ items: [updated] });
});
