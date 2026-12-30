import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  mutationChecks,
  pluginInstallations,
  user,
  workspaceInstallations,
} from '@texivora/database/schema';
import { note, notePage } from '@texivora/notes-plugin';
import { server } from '@texivora/notes-plugin/server';
import { notes } from '@texivora/notes-plugin/tables';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { createPrivateBackend } from '../src/private';
import { createManagement, createPluginServers, createRole } from './helpers';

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

/** Notes is not offered on the Plugins page, so its installation is made here. */
async function installNotes(applicationId: string) {
  const [installation] = await db
    .insert(pluginInstallations)
    .values({
      id: crypto.randomUUID(),
      applicationId,
      pluginId: server.id,
      releaseVersion: '0.0.0',
      artifactDigest: 'texivora:0.0.0',
    })
    .returning();

  return installation!;
}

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
    role: 'viewer',
  });
  const executionId = crypto.randomUUID();
  const owner = createPluginServers(db, ownerId, executionId);
  const installation = await installNotes(application.id);

  function execute(request: unknown) {
    return owner.run(application.id, server.id, request);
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

it('persists validated notes, isolates projects, and correlates audit records', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest(' Trimmed ')));
  expect(created).toMatchObject({
    title: 'Trimmed',
    body: 'Content',
    revision: 1,
  });
  expect(notePage.parse(await f.execute(listRequest)).items).toEqual([created]);
  // Another project that has Notes reads and changes only its own.
  await installNotes(f.sibling.id);
  expect(
    notePage.parse(await f.owner.run(f.sibling.id, server.id, listRequest))
      .items,
  ).toEqual([]);
  await expect(
    f.owner.run(f.sibling.id, server.id, {
      kind: 'action',
      name: 'update',
      input: { id: created.id, expectedRevision: 1, title: 'Stolen', body: '' },
    }),
  ).rejects.toThrow();
  const events = await db
    .select()
    .from(auditEvents)
    .where(eq(auditEvents.executionId, f.executionId));
  expect(events.map((event) => event.operation)).toEqual(['notes.create']);
  expect(
    events.every(
      (event) =>
        event.applicationId === f.application.id && event.actorId === f.ownerId,
    ),
  ).toBe(true);
});

it('goes by the role of a person, and enforces revocation and tenant isolation', async () => {
  const f = await fixture();
  await f.execute(createRequest());
  const client = createPluginServers(db, f.clientId);
  await expect(
    client.run(f.application.id, server.id, listRequest),
  ).rejects.toThrow();
  const reader = await createRole(db, f.ownerId, f.application.workspaceId, {
    name: 'Reader',
    startsWith: 'nothing',
    except: ['notes.list'],
  });
  await db
    .update(applicationGrants)
    .set({ roleId: reader })
    .where(eq(applicationGrants.userId, f.clientId));
  expect(
    notePage.parse(await client.run(f.application.id, server.id, listRequest))
      .items,
  ).toHaveLength(1);
  await expect(
    client.run(f.application.id, server.id, createRequest()),
  ).rejects.toThrow();
  await expect(
    createPluginServers(db, f.strangerId).run(
      f.application.id,
      server.id,
      listRequest,
    ),
  ).rejects.toThrow();
  await db
    .delete(applicationGrants)
    .where(eq(applicationGrants.userId, f.clientId));
  await expect(
    client.run(f.application.id, server.id, listRequest),
  ).rejects.toThrow();
  const other = await fixture();
  await expect(
    other.owner.run(f.application.id, server.id, listRequest),
  ).rejects.toThrow();
});

it('runs only a plugin that the project has', async () => {
  const f = await fixture();
  await expect(
    f.owner.run(f.sibling.id, server.id, listRequest),
  ).rejects.toThrow();
  await expect(
    f.owner.run(f.application.id, crypto.randomUUID(), listRequest),
  ).rejects.toThrow();

  // Turning it off closes it, without taking the notes away.
  const created = note.parse(await f.execute(createRequest()));

  async function setEnabled(enabled: boolean) {
    await db
      .update(pluginInstallations)
      .set({ enabled })
      .where(eq(pluginInstallations.id, f.installation.id));
  }

  await setEnabled(false);
  await expect(f.execute(listRequest)).rejects.toThrow();
  await expect(f.execute(createRequest())).rejects.toThrow();
  await setEnabled(true);

  // One that the whole workspace has counts for each of its projects, and a
  // project that had it before keeps its notes.
  await db.insert(workspaceInstallations).values({
    id: crypto.randomUUID(),
    workspaceId: f.application.workspaceId,
    pluginId: server.id,
    releaseVersion: '0.0.0',
    artifactDigest: 'texivora:0.0.0',
  });
  expect(notePage.parse(await f.execute(listRequest)).items).toEqual([created]);
  const inSibling = note.parse(
    await f.owner.run(f.sibling.id, server.id, createRequest('Sibling')),
  );
  expect(
    notePage.parse(await f.owner.run(f.sibling.id, server.id, listRequest))
      .items,
  ).toEqual([inSibling]);
  expect(notePage.parse(await f.execute(listRequest)).items).toEqual([created]);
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
    'notes.create',
    'notes.update',
  ]);
});

it('rolls back note writes and revisions when audit insertion fails', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest()));
  await db.run(
    sql`CREATE TRIGGER test_notes_audit_failure BEFORE INSERT ON audit_events WHEN NEW.operation IN ('notes.create', 'notes.update') BEGIN SELECT RAISE(ABORT, 'test_notes_audit_failure'); END`,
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
      id: `${f.application.id}-${id}`,
      applicationId: f.application.id,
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

it('never moves a note or an installation to another project', async () => {
  const f = await fixture();
  const created = note.parse(await f.execute(createRequest()));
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
  await installNotes(application.id);
  const plugin = { projectId: application.id, pluginId: server.id };
  const { answer, autoPublish } = await operations.plugins.run({
    ...plugin,
    request: createRequest('Transport'),
  });
  // Notes say nothing about a site, so none is published again.
  expect(autoPublish).toEqual([]);
  expect(
    await operations.plugins.run({ ...plugin, request: listRequest }),
  ).toMatchObject({ answer: { items: [note.parse(answer)] } });
});
