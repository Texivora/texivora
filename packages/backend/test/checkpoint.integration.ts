import { readdir, readFile } from 'node:fs/promises';
import { checkedPerson, core, projectAccess } from '@texivora/core-plugin';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  mutationChecks,
  user,
  workspaceInstallations,
  workspaces,
} from '@texivora/database/schema';
import { server as notesServer } from '@texivora/notes-plugin/server';
import { server as permissionsServer } from '@texivora/permissions-plugin/server';
import { definePlugin, defineServer } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { eq, sql } from 'drizzle-orm';
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { includedPlugins } from '../src/services/included-plugins';
import type { IncludedServer } from '../src/services/included-servers';
import {
  createCollections,
  createPages,
  createPluginServers,
  createPlugins,
  createProjects,
  createQueries,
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

/** Runs while the plugin answers, as something else that happens then. */
let meanwhile: () => Promise<unknown> = async () => undefined;

const refusal = z.object({ action: z.string() });

const refusals = sqliteTable('test_refusals', {
  id: text().primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  title: text().notNull(),
});

/** Decides what people can't do, besides what their roles say. */
const guard = definePlugin({
  type: 'feature',
  name: 'Guard',
  uses: { core },
  queries: {
    refusedTo: {
      label: 'See what someone can’t do',
      input: checkedPerson,
      output: z.array(projectAccess),
    },
  },
  actions: {
    refuse: { label: 'Refuse something', input: refusal },
  },
  contributes: ({ core }, own) => [
    core.checkpoint.add({ key: 'refusals', decides: own.refusedTo }),
  ],
});

const guardServer: IncludedServer = {
  // Of a plugin that a workspace can install, as one that decides would be.
  id: includedPlugins[0]!.id,
  name: 'guard',
  plugin: guard,
  tables: { refusals },
  server: defineServer(guard, {
    tables: { refusals: fromDrizzle(refusals) },
    queries: {
      refusedTo: async ({ tables }, { grants }) => {
        const found = await tables.refusals.find({ limit: 100 });
        await meanwhile();

        return grants.map(({ projectId }) => ({
          projectId,
          startsWith: 'everything' as const,
          except: found.map(({ title }) => title),
          limits: [],
        }));
      },
    },
    actions: {
      refuse: async ({ commit }, { action }) => {
        await commit((tables) => [tables.refusals.insert({ title: action })]);
      },
    },
  }),
};
const servers = [permissionsServer, notesServer, guardServer];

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

  await db.run(
    sql`CREATE TABLE test_refusals (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, title TEXT NOT NULL)`,
  );
});

afterAll(async () => {
  try {
    expect(await db.select().from(mutationChecks)).toEqual([]);
  } finally {
    await runtime.dispose();
  }
});

async function fixture(
  installed: IncludedServer[] = [notesServer, guardServer],
) {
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
    start: 'web-app-with-backend',
  });
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: designerId,
    role: 'designer',
  });

  for (const { id } of installed) {
    await db.insert(workspaceInstallations).values({
      id: crypto.randomUUID(),
      workspaceId,
      pluginId: id,
      releaseVersion: '0.0.0',
      artifactDigest: 'texivora:0.0.0',
    });
  }

  const parts = await db.all<{ id: string; kind: string }>(
    sql`SELECT id, kind FROM project_parts WHERE application_id = ${project.id}`,
  );
  const app = parts.find(({ kind }) => kind === 'web');
  const backend = parts.find(({ kind }) => kind === 'backend');

  /** Adds a page as someone, with each call a request of its own. */
  function addPage(actorId: string, database = db, included = servers) {
    return createPages(database, actorId, undefined, included).createPage(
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

  return {
    ownerId,
    designerId,
    workspaceId,
    projectId: project.id,
    backendId: backend!.id,
    addPage,
    run,
    refuse,
  };
}

const listNotes = { kind: 'query', name: 'list', input: { limit: 20 } };

it('stops what a plugin refuses, for everyone but the owner', async () => {
  const f = await fixture();
  await f.addPage(f.designerId);
  await f.refuse('editor.editPages');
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
  meanwhile = () => f.refuse('editor.editPages');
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

it('lets only the owner in when nothing decides', async () => {
  const f = await fixture([]);
  await expect(f.addPage(f.designerId, db, [])).rejects.toMatchObject({
    code: 'access_denied',
  });
  await f.addPage(f.ownerId, db, []);
});

it('ignores the plugin once the workspace no longer has it', async () => {
  const f = await fixture();
  await f.refuse('editor.editPages');
  await db
    .delete(workspaceInstallations)
    .where(eq(workspaceInstallations.pluginId, guardServer.id));
  await f.addPage(f.designerId);
});

it('stops a write when a plugin that decides is added after it was checked', async () => {
  const f = await fixture([notesServer]);
  const plugins = createPlugins(db, f.ownerId, undefined, servers);
  let batches = 0;
  // Adds it between the check of a request, which is its first batch, and its
  // write.
  const late = createDatabase(
    new Proxy(binding, {
      get: (target, key) =>
        key === 'batch'
          ? async (statements: D1PreparedStatement[]) => {
              batches += 1;

              if (batches === 2) {
                await plugins.installForWorkspace(f.projectId, guardServer.id);
              }

              return target.batch(statements);
            }
          : Reflect.get(target, key).bind(target),
    }),
  ).db;
  await expect(f.addPage(f.designerId, late)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await f.addPage(f.designerId);

  // A later version of the backend that lacks it doesn't let everyone in.
  await expect(
    f.addPage(f.designerId, db, [permissionsServer, notesServer]),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await f.addPage(f.ownerId, db, [permissionsServer, notesServer]);
});

it('shows no drafts of live items to who can design but not edit items', async () => {
  const f = await fixture();
  const titleField = crypto.randomUUID();
  const owner = createCollections(db, f.ownerId, undefined, servers);
  const designer = createCollections(db, f.designerId, undefined, servers);
  const posts = await owner.createCollection(f.projectId, f.backendId, {
    name: 'Posts',
    fields: [{ id: titleField, name: 'Title', type: 'text' }],
  });
  await owner.createItem(f.projectId, f.backendId, posts.id, 'live', {
    values: { [titleField]: 'Secret' },
  });

  function preview(environment: 'development' | 'live') {
    return createQueries(db, f.designerId, undefined, servers).previewQuery(
      f.projectId,
      f.backendId,
      {
        query: 'SELECT title FROM posts',
        parameters: {},
        steps: [],
        environment,
      },
    );
  }

  function previewNumber() {
    return designer.previewFields(f.projectId, f.backendId, posts.id, {
      fields: [{ id: titleField, name: 'Title', type: 'number' }],
    });
  }

  expect(await preview('live')).toMatchObject({ rows: [['Secret']] });
  expect((await previewNumber()).changes).toMatchObject([
    { lost: 1, examples: ['Secret'] },
  ]);

  // Someone who may no longer edit items gets none, even when that changes
  // while they are read.
  meanwhile = async () => {
    meanwhile = async () => undefined;
    await f.refuse('editor.editItems');
  };

  await expect(
    designer.listItems(f.projectId, f.backendId, posts.id, 'live'),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await expect(preview('live')).rejects.toMatchObject({
    code: 'access_denied',
  });
  expect(await preview('development')).toMatchObject({ status: 'ready' });
  expect((await previewNumber()).changes).toMatchObject([
    { lost: 1, examples: [] },
  ]);
  await expect(
    designer.copyLiveItems(f.projectId, f.backendId, posts.id),
  ).rejects.toMatchObject({ code: 'access_denied' });
});
