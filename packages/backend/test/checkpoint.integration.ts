import { readdir, readFile } from 'node:fs/promises';
import { checkedPerson, core, rule } from '@texivora/core-plugin';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  mutationChecks,
  user,
  workspaceInstallations,
  workspaces,
} from '@texivora/database/schema';
import { server as notesServer } from '@texivora/notes-plugin/server';
import { notes } from '@texivora/notes-plugin/tables';
import {
  action,
  definePlugin,
  defineServer,
  query,
} from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import type { IncludedServer } from '../src/services/included-servers';
import { createPages, createPluginServers, createProjects } from './helpers';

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

/** Runs while the plugin answers, as something else that happens then. */
let meanwhile: () => Promise<unknown> = async () => undefined;

const refusal = z.object({ action: z.string() });

/** Decides what people can't do. It keeps that as notes, to need no table. */
const guard = definePlugin({
  type: 'feature',
  name: 'Guard',
  uses: { core },
  queries: {
    refusedTo: query({
      label: 'See what someone can’t do',
      input: checkedPerson,
      output: z.array(rule),
    }),
  },
  actions: {
    refuse: action({ label: 'Refuse something', input: refusal }),
  },
  contributes: ({ core }, own) => [
    core.checkpoint.add({ key: 'refusals', decides: own.refusedTo }),
  ],
});

const guardServer: IncludedServer = {
  id: crypto.randomUUID(),
  name: 'guard',
  plugin: guard,
  tables: { refusals: notes },
  server: defineServer(guard, {
    tables: { refusals: fromDrizzle(notes) },
    queries: {
      refusedTo: async ({ tables }) => {
        const found = await tables.refusals.find({
          orderBy: 'createdAt',
          limit: 100,
        });
        await meanwhile();

        return found.map(({ title }) => ({
          action: title,
          allows: false as const,
        }));
      },
    },
    actions: {
      refuse: async ({ commit }, { action }) => {
        await commit((tables) => [
          tables.refusals.insert({ title: action, body: '', createdAt: 1 }),
        ]);
      },
    },
  }),
};
const servers = [notesServer, guardServer];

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
  meanwhile = async () => undefined;
  const ownerId = crypto.randomUUID();
  const designerId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, designerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Test',
      emailVerified: false,
    })),
  );
  await db
    .insert(workspaces)
    .values({ id: workspaceId, ownerId, name: 'Guarded' });
  const project = await createProjects(db, ownerId).createProject(workspaceId, {
    name: 'Guarded',
    description: '',
    start: 'website',
  });
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: designerId,
    role: 'designer',
  });
  await db.insert(workspaceInstallations).values(
    servers.map(({ id }) => ({
      id: crypto.randomUUID(),
      workspaceId,
      pluginId: id,
      releaseVersion: '0.0.0',
      artifactDigest: 'texivora:0.0.0',
    })),
  );
  const [app] = await db.all<{ id: string }>(
    sql`SELECT id FROM project_parts WHERE application_id = ${project.id} AND kind = 'web'`,
  );

  /** Adds a page as someone, with each call a request of its own. */
  function addPage(actorId: string) {
    return createPages(db, actorId, undefined, servers).createPage(
      project.id,
      app!.id,
      crypto.randomUUID().slice(0, 8),
    );
  }

  function run(actorId: string, pluginId: string, request: unknown) {
    return createPluginServers(db, actorId, undefined, servers).run(
      project.id,
      pluginId,
      request,
    );
  }

  function refuse(name: string) {
    return run(ownerId, guardServer.id, {
      kind: 'action',
      name: 'refuse',
      input: { action: name },
    });
  }

  return { ownerId, designerId, workspaceId, addPage, run, refuse };
}

const listNotes = { kind: 'query', name: 'list', input: { limit: 20 } };

it('stops what a plugin refuses, for everyone but the owner', async () => {
  const f = await fixture();
  await f.addPage(f.designerId);
  await f.refuse('pages.edit');
  await expect(f.addPage(f.designerId)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await f.addPage(f.ownerId);

  // Those of a plugin are named after it.
  await f.run(f.designerId, notesServer.id, listNotes);
  await f.refuse('notes.list');
  await expect(
    f.run(f.designerId, notesServer.id, listNotes),
  ).rejects.toMatchObject({ code: 'access_denied' });
});

it('stops a write when a rule changes after it was checked', async () => {
  const f = await fixture();
  meanwhile = () => f.refuse('pages.edit');
  await expect(f.addPage(f.designerId)).rejects.toMatchObject({
    code: 'access_denied',
  });
});

it('lets only the owner in when the plugin can’t answer', async () => {
  const f = await fixture();
  meanwhile = () => Promise.reject(new Error('Broken'));
  await expect(f.addPage(f.designerId)).rejects.toThrow();
  await f.addPage(f.ownerId);
});

it('ignores the plugin once the workspace no longer has it', async () => {
  const f = await fixture();
  await f.refuse('pages.edit');
  await db
    .delete(workspaceInstallations)
    .where(eq(workspaceInstallations.pluginId, guardServer.id));
  await f.addPage(f.designerId);
});
