import { readdir, readFile } from 'node:fs/promises';
import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' };
import brands from '@iconify-json/simple-icons/icons.json' with {
  type: 'json',
};
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  pluginInstallations,
  pluginInstalls,
  user,
} from '@texivora/database/schema';
import { iconSubset, readIconPack } from '@texivora/icons-plugin';
import { createPageDocument, releaseKey } from '@texivora/kernel';
import { describePlugin, type Plugin } from '@texivora/plugin-sdk';
import { eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { catalog } from '../src/plugins/catalog';
import {
  createComponents,
  createIconPacks,
  createIcons,
  createManagement,
  createPages,
  createPlugins,
  createProjects,
  createSites,
  createWorkspacePlugins,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['IMAGES', 'SITES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const bucket = (await runtime.getR2Bucket('IMAGES')) as unknown as R2Bucket;
const sites = (await runtime.getR2Bucket('SITES')) as unknown as R2Bucket;
const { db } = createDatabase(binding);
const [lines, logos] = catalog;

function licenseText(name: string) {
  return readFile(
    new URL(`../../../plugins/${name}/LICENSE`, import.meta.url),
    'utf8',
  );
}

/** The icons a plugin's page shows, as Studio's build takes them out. */
function previewOf(
  plugin: Plugin<'assets'>,
  pack: Parameters<typeof iconSubset>[0],
) {
  return iconSubset(
    pack,
    describePlugin(plugin).sections.flatMap((section) =>
      section.type === 'gallery' ? section.items.map(({ icon }) => icon) : [],
    ),
  );
}

const files: Record<string, unknown> = {
  [lines!.file]: lucide,
  [lines!.licenseFile]: await licenseText('lucide'),
  [lines!.previewFile]: previewOf(lines!.plugin, lucide),
  [logos!.file]: brands,
  [logos!.previewFile]: previewOf(logos!.plugin, brands),
  [logos!.licenseFile]: await licenseText('simple-icons'),
};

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
  const viewerId = crypto.randomUUID();
  const strangerId = crypto.randomUUID();
  await db.insert(user).values(
    [ownerId, viewerId, strangerId].map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Plugins test',
    })),
  );
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Plugins',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace!.id,
    { name: 'Site', description: '', start: 'website' },
  );
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: viewerId,
    role: 'viewer',
  });

  return {
    ownerId,
    project,
    owner: createPlugins(db, ownerId, bucket, files),
    viewer: createPlugins(db, viewerId, bucket, files),
    stranger: createPlugins(db, strangerId, bucket, files),
  };
}

/** Installs the plugin and reads its installation, once it is done. */
async function install(
  plugins: ReturnType<typeof createPlugins>,
  projectId: string,
  pluginId: string,
) {
  await plugins.installPlugin(projectId, pluginId);
  const { installation } = (await plugins.listPlugins(projectId)).find(
    ({ id }) => id === pluginId,
  )!;

  return installation!;
}

it('lists what plugins say about themselves, with the icons they show', async () => {
  const { ownerId, owner, project } = await fixture();
  const [plugin] = await owner.listPlugins(project.id);
  const { house } = readIconPack(lucide).icons;

  expect(plugin).toMatchObject({
    name: 'Lucide',
    category: 'Icons',
    preview: { type: 'gallery' },
    drawings: { house },
  });
  // Studio serves the license that has to come with them.
  expect(plugin!.sections.at(-1)).toMatchObject({
    items: [{ label: 'License', url: lines!.licenseFile }],
  });

  // Markup that does more than draw never reaches a browser.
  const unsafe = createPlugins(db, ownerId, bucket, {
    ...files,
    [lines!.previewFile]: { icons: { house: { body: '<script/>' } } },
  });
  const [listed] = await unsafe.listPlugins(project.id);
  expect(listed!.name).toBe('Lucide');
  expect(listed!.drawings).toEqual({});
});

it('installs a pinned version once and removes it', async () => {
  const { owner, viewer, project } = await fixture();
  const installed = await install(owner, project.id, lines!.id);

  expect(await install(owner, project.id, lines!.id)).toEqual(installed);
  expect(
    (await viewer.listPlugins(project.id)).map(({ name, installation }) => [
      name,
      installation,
    ]),
  ).toEqual([
    ['Lucide', installed],
    ['Simple Icons', undefined],
  ]);

  // The checked icons are kept apart from the catalog's file.
  const [record] = await db
    .select()
    .from(pluginInstallations)
    .where(eq(pluginInstallations.id, installed.id));
  const folder = `plugins/${record!.artifactDigest.replace('sha256:', '')}`;
  const index = await (await bucket.get(`${folder}/index.json`))!.json<{
    iconsPerFile: number;
    names: string[];
  }>();
  const file = Math.floor(index.names.indexOf('house') / index.iconsPerFile);
  const icons = await (await bucket.get(`${folder}/icons-${file}.json`))!.json<
    Record<string, unknown>
  >();
  expect(record!.releaseVersion).toBe(lines!.version);
  expect(icons.house).toEqual(readIconPack(lucide).icons.house);

  await owner.removePlugin(project.id, installed.id);
  expect(
    (await owner.listPlugins(project.id)).some((item) => item.installation),
  ).toBe(false);
  expect(
    (
      await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.applicationId, project.id))
    )
      .map((event) => event.operation)
      .filter((operation) => operation.startsWith('plugin.')),
  ).toEqual(['plugin.installed', 'plugin.removed']);
});

it('refuses people who cannot design the project', async () => {
  const { owner, viewer, stranger, project } = await fixture();
  const other = await fixture();
  const installed = await install(owner, project.id, lines!.id);
  const denied = { code: 'access_denied' };

  await expect(stranger.listPlugins(project.id)).rejects.toMatchObject(denied);

  for (const person of [viewer, stranger]) {
    await expect(
      person.installPlugin(project.id, logos!.id),
    ).rejects.toMatchObject(denied);
    await expect(
      person.removePlugin(project.id, installed.id),
    ).rejects.toMatchObject(denied);
  }

  // An installation belongs to its own project.
  await expect(
    other.owner.removePlugin(other.project.id, installed.id),
  ).rejects.toMatchObject(denied);
});

it('leaves plugins from outside the catalog alone', async () => {
  const { owner, project } = await fixture();

  await expect(
    owner.installPlugin(project.id, crypto.randomUUID()),
  ).rejects.toMatchObject({ code: 'access_denied' });

  // Notes is installed another way.
  const id = crypto.randomUUID();
  await db.insert(pluginInstallations).values({
    id,
    applicationId: project.id,
    pluginId: crypto.randomUUID(),
    releaseVersion: '1.0.0',
    artifactDigest: 'sha256:test',
  });

  await expect(owner.removePlugin(project.id, id)).rejects.toMatchObject({
    code: 'access_denied',
  });
});

it('installs nothing when a pack does not pass its check', async () => {
  const { ownerId, project, owner } = await fixture();
  const unsafe = createPlugins(db, ownerId, bucket, {
    ...files,
    [lines!.file]: { icons: { bad: { body: '<script/>' } } },
  });

  await unsafe.installPlugin(project.id, lines!.id);
  const [failed] = await owner.listPlugins(project.id);
  expect(failed).toMatchObject({ install: { status: 'failed' } });
  expect(failed!.installation).toBeUndefined();

  // It can be tried again.
  await owner.installPlugin(project.id, lines!.id);
  const [plugin] = await owner.listPlugins(project.id);
  expect(plugin).toMatchObject({
    install: { status: 'completed' },
    installation: { version: lines!.version },
  });
  expect(plugin!.install!.completed).toBe(plugin!.install!.total);
});

it('goes on with an install that stopped, and lets it be tried again', async () => {
  const { ownerId, owner, project } = await fixture();
  const other = await fixture();
  const minute = 60 * 1000;
  const row = (projectId: string, actorId: string, age: number) => ({
    id: crypto.randomUUID(),
    actorId,
    projectId,
    pluginId: lines!.id,
    version: lines!.version,
    createdAt: Date.now() - age,
    updatedAt: Date.now() - age,
  });

  // A fresh one is left to whoever is on it, and is not started twice.
  await db.insert(pluginInstalls).values(row(project.id, ownerId, 0));
  await owner.installPlugin(project.id, lines!.id);
  await owner.resumeInstalls();
  expect((await owner.listPlugins(project.id))[0]).toMatchObject({
    install: { status: 'running' },
    installation: undefined,
  });

  await db
    .update(pluginInstalls)
    .set({ updatedAt: Date.now() - 2 * minute })
    .where(eq(pluginInstalls.projectId, project.id));
  await owner.resumeInstalls();
  expect((await owner.listPlugins(project.id))[0]).toMatchObject({
    install: { status: 'completed' },
    installation: { version: lines!.version },
  });

  // Nothing goes on with it, so it counts as failed.
  await db
    .insert(pluginInstalls)
    .values(row(other.project.id, other.ownerId, 5 * minute));
  expect((await other.owner.listPlugins(other.project.id))[0]).toMatchObject({
    install: { status: 'failed' },
  });
  await owner.resumeInstalls();
  expect((await other.owner.listPlugins(other.project.id))[0]).toMatchObject({
    install: { status: 'failed' },
    installation: undefined,
  });
  expect(await install(other.owner, other.project.id, lines!.id)).toMatchObject(
    { version: lines!.version },
  );
});

it('does not go on with a version the catalog no longer has', async () => {
  const { ownerId, owner, project } = await fixture();
  await db.insert(pluginInstalls).values({
    id: crypto.randomUUID(),
    actorId: ownerId,
    projectId: project.id,
    pluginId: lines!.id,
    version: 'earlier',
    createdAt: Date.now() - 2 * 60 * 1000,
    updatedAt: Date.now() - 2 * 60 * 1000,
  });

  await owner.resumeInstalls();

  expect((await owner.listPlugins(project.id))[0]).toMatchObject({
    install: { status: 'failed' },
    installation: undefined,
  });
});

it('installs nothing for someone who lost access meanwhile', async () => {
  const { viewer, owner, project } = await fixture();
  const [grant] = await db
    .select()
    .from(applicationGrants)
    .where(eq(applicationGrants.applicationId, project.id));
  await db.insert(pluginInstalls).values({
    id: crypto.randomUUID(),
    actorId: grant!.userId,
    projectId: project.id,
    pluginId: lines!.id,
    version: lines!.version,
    createdAt: Date.now() - 2 * 60 * 1000,
    updatedAt: Date.now() - 2 * 60 * 1000,
  });

  await owner.resumeInstalls();

  expect((await viewer.listPlugins(project.id))[0]).toMatchObject({
    install: { status: 'failed' },
    installation: undefined,
  });
});

it('notifies only the person who installed it, until they dismiss it', async () => {
  const { viewer, owner, project } = await fixture();
  await owner.installPlugin(project.id, lines!.id);

  const [notification] = await owner.listInstalls();
  expect(notification).toMatchObject({
    projectId: project.id,
    plugin: 'Lucide',
    status: 'completed',
  });
  expect(await viewer.listInstalls()).toEqual([]);

  await viewer.dismissInstall(notification!.id);
  expect(await owner.listInstalls()).toHaveLength(1);
  await owner.dismissInstall(notification!.id);
  expect(await owner.listInstalls()).toEqual([]);
});

/** Icons that can be told apart, as a browser sends them. */
function drawnIcons(count: number, from = 0) {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `icon-${from + index}`,
      { body: `<path d="M0 ${from + index}"/>`, width: 24, height: 24 },
    ]),
  );
}

function newPack(icons: number) {
  return {
    name: 'Shapes',
    version: '1.0.0',
    origin: 'iconify:shapes',
    author: { name: 'Someone' },
    license: { name: 'MIT', url: 'https://example.com/license' },
    icons,
    samples: drawnIcons(2),
  };
}

it('adds a pack to a workspace, whose projects can install it', async () => {
  const { ownerId, owner, viewer, project } = await fixture();
  const other = await fixture();
  const own = createWorkspacePlugins(db, ownerId, bucket);
  const packs = createIconPacks(db, ownerId, bucket);
  const contents = {
    names: Object.keys(drawnIcons(250)),
    aliases: { first: 'icon-0' },
    license: 'Free to use, with this text.',
  };
  const { pluginId } = await packs.startPack(project.id, newPack(250));
  const store = (file: number, icons: ReturnType<typeof drawnIcons>) =>
    packs.storeIcons(project.id, pluginId, { file, icons });

  await store(0, drawnIcons(200));
  // It is not there for anyone before all of its icons are.
  await expect(
    packs.finishPack(project.id, pluginId, contents),
  ).rejects.toMatchObject({ details: { reason: 'incomplete' } });
  await expect(
    store(1, {
      ...drawnIcons(49, 200),
      bad: { body: '<script/>', width: 24, height: 24 },
    }),
  ).rejects.toMatchObject({ details: { reason: 'icons' } });
  expect(await owner.listPlugins(project.id)).toHaveLength(2);

  await store(1, drawnIcons(50, 200));
  await packs.finishPack(project.id, pluginId, contents);
  const added = (await viewer.listPlugins(project.id)).at(-1)!;
  expect(added).toMatchObject({
    id: pluginId,
    name: 'Shapes',
    editable: undefined,
    installation: { version: '1.0.0' },
  });
  await expect(packs.startPack(project.id, newPack(1))).rejects.toMatchObject({
    details: { reason: 'added' },
  });

  // Its icons are used like those of any pack.
  const icons = createIcons(db, ownerId, bucket);
  expect(await icons.listIcons(project.id)).toMatchObject([
    { id: pluginId, name: 'Shapes', aliases: contents.aliases },
  ]);
  const { icons: found, licenses } = await icons.drawings(project.id, [
    { pack: pluginId, name: 'icon-249' },
  ]);
  expect([...found.values()]).toEqual(Object.values(drawnIcons(1, 249)));
  expect(licenses).toEqual([{ pack: 'Shapes', text: contents.license }]);

  // Another project of the workspace can install it, and nobody else.
  const second = await createProjects(db, ownerId).createProject(
    project.workspaceId,
    { name: 'Second', description: '', start: 'website' },
  );
  await expect(
    other.owner.installPlugin(other.project.id, pluginId),
  ).rejects.toMatchObject({ code: 'access_denied' });
  expect(await other.owner.listPlugins(other.project.id)).toHaveLength(2);
  const installed = await install(owner, second.id, pluginId);
  expect(await install(owner, second.id, pluginId)).toEqual(installed);

  // It can be deleted once no project has it.
  await owner.removePlugin(project.id, added.installation!.id);
  await expect(own.deletePlugin(project.id, pluginId)).rejects.toThrow(
    'Second',
  );
  await owner.removePlugin(second.id, installed.id);
  await own.deletePlugin(project.id, pluginId);
  expect(await owner.listPlugins(project.id)).toHaveLength(2);
});

it('changes what a plugin says and which projects can use it', async () => {
  const { ownerId, owner, viewer, project } = await fixture();
  const other = await fixture();
  const own = createWorkspacePlugins(db, ownerId, bucket);
  const packs = createIconPacks(db, ownerId, bucket);
  const { origin: _origin, ...pack } = newPack(1);
  const { pluginId } = await packs.startPack(project.id, pack);
  await packs.storeIcons(project.id, pluginId, {
    file: 0,
    icons: drawnIcons(1),
  });
  await packs.finishPack(project.id, pluginId, {
    names: ['icon-0'],
    aliases: {},
    license: 'All rights reserved.',
  });
  const second = await createProjects(db, ownerId).createProject(
    project.workspaceId,
    { name: 'Second', description: '', start: 'website' },
  );
  await db
    .update(applicationGrants)
    .set({ role: 'designer' })
    .where(eq(applicationGrants.applicationId, project.id));
  const [grant] = await db
    .select()
    .from(applicationGrants)
    .where(eq(applicationGrants.applicationId, project.id));
  await db
    .insert(applicationGrants)
    .values({ ...grant!, applicationId: second.id });
  const changes = {
    name: 'Brand',
    description: '',
    credits: {
      author: 'Studio North',
      license: { name: 'Bought', url: 'https://example.com/terms' },
    },
    projects: [project.id],
  };
  const change = (more: Partial<typeof changes>, projectId = project.id) =>
    own.changePlugin(projectId, pluginId, { ...changes, ...more });
  const find = async (plugins: typeof owner, projectId: string) =>
    (await plugins.listPlugins(projectId)).find(({ id }) => id === pluginId);

  await change({});
  expect(await find(owner, project.id)).toMatchObject({
    name: 'Brand',
    description: '1 icon by Studio North.',
    offered: true,
    editable: {
      description: '',
      credits: changes.credits,
      projects: [project.id],
    },
  });
  // What a site publishes names whoever made them, as it says now.
  const { licenses } = await createIcons(db, ownerId, bucket).drawings(
    project.id,
    [{ pack: pluginId, name: 'icon-0' }],
  );
  expect(licenses).toEqual([
    {
      pack: 'Brand',
      text: 'Brand by Studio North\nLicense: Bought (https://example.com/terms)\n\nAll rights reserved.',
    },
  ]);

  // Only its owner hears of it in a project that cannot use it.
  expect((await find(viewer, project.id))?.editable).toBeUndefined();
  expect(await find(viewer, second.id)).toBeUndefined();
  expect(await find(owner, second.id)).toMatchObject({ offered: false });

  for (const person of [owner, viewer]) {
    await expect(
      person.installPlugin(second.id, pluginId),
    ).rejects.toMatchObject({ code: 'access_denied' });
  }

  // A project that has it cannot be left out, nor one of others let in.
  await expect(change({ projects: [second.id] })).rejects.toThrow(
    'Projects still have it: Site.',
  );
  await expect(
    change({ projects: [project.id, other.project.id] }),
  ).rejects.toMatchObject({ code: 'access_denied' });

  for (const [personId, projectId] of [
    [grant!.userId, project.id],
    [other.ownerId, project.id],
    [other.ownerId, other.project.id],
  ] as const) {
    await expect(
      createWorkspacePlugins(db, personId, bucket).changePlugin(
        projectId,
        pluginId,
        changes,
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
  }

  await change({ projects: [project.id, second.id] }, second.id);
  await viewer.installPlugin(second.id, pluginId);
  expect((await find(viewer, second.id))?.installation).toBeDefined();
});

it('gives a pack other icons, but keeps those that are shown', async () => {
  const { ownerId, owner, viewer, project } = await fixture();
  const other = await fixture();
  const packs = createIconPacks(db, ownerId, bucket);
  const { origin: _origin, ...pack } = newPack(2);
  const names = Object.keys(drawnIcons(2));
  const contents = { names, aliases: {}, license: 'All rights reserved.' };
  const { pluginId } = await packs.startPack(project.id, pack);
  await packs.storeIcons(project.id, pluginId, {
    file: 0,
    icons: drawnIcons(2),
  });
  await packs.finishPack(project.id, pluginId, contents);
  const { installation } = (await owner.listPlugins(project.id)).at(-1)!;
  const [first] = await db
    .select()
    .from(pluginInstallations)
    .where(eq(pluginInstallations.id, installation!.id));

  /** Sends all icons of the pack again, without the last step. */
  async function send(icons: ReturnType<typeof drawnIcons>, version: string) {
    const change = await packs.startIconChange(project.id, pluginId, {
      version,
      icons: Object.keys(icons).length,
      samples: icons,
    });
    await packs.storeIcons(project.id, change.pluginId, { file: 0, icons });

    return () =>
      packs.finishPack(project.id, change.pluginId, {
        names: Object.keys(icons),
        aliases: {},
        license: '',
      });
  }

  // A page shows the first icon.
  const pages = createPages(db, ownerId);
  const document = createPageDocument();
  const size = { mode: 'fixed' as const, value: 24 };
  document.nodes.push({
    id: 'icon',
    parentId: 'root',
    type: 'icon',
    icon: { pack: pluginId, name: 'icon-0' },
    label: '',
    width: size,
    height: size,
  });
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document,
  });
  await expect((await send(drawnIcons(1, 1), '1.0.0'))()).rejects.toThrow(
    'Pages or components of Site still show icons you removed: icon-0.',
  );
  expect((await packs.readIcons(project.id, pluginId, 0)).icons).toEqual(
    drawnIcons(2),
  );

  // The other one can go, and a drawing can change.
  const { 'icon-9': redrawn } = drawnIcons(1, 9);
  const next = { 'icon-0': redrawn!, ...drawnIcons(1, 5) };
  const finish = await send(next, '1.0.0');
  await finish();
  expect((await viewer.listPlugins(project.id)).at(-1)).toMatchObject({
    description: '2 icons by Someone.',
    drawings: next,
    installation: { id: installation!.id, version: '1.1.0' },
  });
  const icons = createIcons(db, ownerId, bucket);
  const { icons: found, licenses } = await icons.drawings(project.id, [
    { pack: pluginId, name: 'icon-0' },
  ]);
  expect([...found.values()]).toEqual([redrawn]);
  expect(licenses[0]!.text).toContain(contents.license);
  // Nothing uses the files it had before.
  const folder = first!.artifactDigest.replace('sha256:', '');
  expect(
    (await bucket.list({ prefix: `plugins/${folder}` })).objects,
  ).toHaveLength(0);

  // What was read before a change does not undo it.
  await expect(send(next, '1.0.0')).rejects.toMatchObject({
    details: { reason: 'changed' },
  });
  // Nor does someone else change or read it.
  const stranger = createIconPacks(db, other.ownerId, bucket);
  const change = { version: '1.1.0', icons: 1, samples: {} };

  for (const projectId of [project.id, other.project.id]) {
    await expect(
      stranger.startIconChange(projectId, pluginId, change),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      stranger.readIcons(projectId, pluginId, 0),
    ).rejects.toMatchObject({ code: 'access_denied' });
  }
});

it('keeps an open pack crediting who made it', async () => {
  const { ownerId, owner, project } = await fixture();
  const own = createWorkspacePlugins(db, ownerId, bucket);
  const packs = createIconPacks(db, ownerId, bucket);
  const { pluginId } = await packs.startPack(project.id, newPack(1));
  await packs.storeIcons(project.id, pluginId, {
    file: 0,
    icons: drawnIcons(1),
  });
  await packs.finishPack(project.id, pluginId, {
    names: ['icon-0'],
    aliases: {},
    license: 'Shapes by Someone',
  });
  const changes = { name: 'Ours', description: 'For buttons', projects: null };
  const { license } = newPack(1);

  await expect(
    own.changePlugin(project.id, pluginId, {
      ...changes,
      credits: { author: 'Us', license },
    }),
  ).rejects.toMatchObject({ code: 'access_denied' });
  // Nor can its icons be other ones than were published.
  await expect(
    packs.startIconChange(project.id, pluginId, {
      version: '1.0.0',
      icons: 1,
      samples: {},
    }),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await own.changePlugin(project.id, pluginId, changes);
  expect((await owner.listPlugins(project.id)).at(-1)).toMatchObject({
    name: 'Ours',
    description: 'For buttons',
  });
  expect(
    (
      await createIcons(db, ownerId, bucket).drawings(project.id, [
        { pack: pluginId, name: 'icon-0' },
      ])
    ).licenses,
  ).toEqual([{ pack: 'Ours', text: 'Shapes by Someone' }]);
});

it('lets only the owner of a workspace add and delete its plugins', async () => {
  const { ownerId, project } = await fixture();
  const other = await fixture();
  const packs = createIconPacks(db, ownerId, bucket);
  const { pluginId } = await packs.startPack(project.id, newPack(1));
  const designerId = crypto.randomUUID();
  await db.insert(user).values({
    id: designerId,
    email: `${designerId}@example.test`,
    name: 'Designer',
  });
  await db.insert(applicationGrants).values({
    applicationId: project.id,
    userId: designerId,
    role: 'designer',
  });
  const denied = { code: 'access_denied' };

  for (const [personId, projectId] of [
    [designerId, project.id],
    [other.ownerId, project.id],
    // Its own project does not give access to another workspace's plugin.
    [other.ownerId, other.project.id],
  ] as const) {
    const person = createIconPacks(db, personId, bucket);

    await expect(
      person.storeIcons(projectId, pluginId, {
        file: 0,
        icons: drawnIcons(1),
      }),
    ).rejects.toMatchObject(denied);
    await expect(
      person.finishPack(projectId, pluginId, {
        names: ['icon-0'],
        aliases: {},
        license: 'MIT',
      }),
    ).rejects.toMatchObject(denied);
    await expect(
      createWorkspacePlugins(db, personId, bucket).deletePlugin(
        projectId,
        pluginId,
      ),
    ).rejects.toMatchObject(denied);
  }

  await expect(
    createIconPacks(db, designerId, bucket).startPack(project.id, newPack(1)),
  ).rejects.toMatchObject(denied);
});

it('reads only the icons of packs the project has', async () => {
  const { ownerId, owner, project } = await fixture();
  const other = await fixture();
  const icons = createIcons(db, ownerId, bucket);
  expect(await icons.listIcons(project.id)).toEqual([]);

  const installed = await install(owner, project.id, lines!.id);
  const [pack] = await icons.listIcons(project.id);
  const at = pack!.names.indexOf('house');
  const file = {
    pack: pack!.id,
    digest: pack!.digest,
    file: Math.floor(at / pack!.iconsPerFile),
  };
  expect((await icons.readIcons(project.id, file))?.house).toEqual(
    readIconPack(lucide).icons.house,
  );
  await expect(icons.listIcons(other.project.id)).rejects.toMatchObject({
    code: 'access_denied',
  });

  // The files stay for other projects, but not for this one.
  await owner.removePlugin(project.id, installed.id);
  expect(await icons.readIcons(project.id, file)).toBeNull();
});

it('publishes the icons a page shows, and refuses ones without a pack', async () => {
  const { ownerId, owner, project } = await fixture();
  const site = createSites(db, ownerId, sites, crypto.randomUUID(), bucket);
  const document = createPageDocument();
  const size = { mode: 'fixed' as const, value: 24 };
  document.nodes.push({
    id: 'icon',
    parentId: 'root',
    type: 'icon',
    icon: { pack: lines!.id, name: 'house' },
    label: 'Home',
    width: size,
    height: size,
  });
  await createPages(db, ownerId).savePage(
    project.id,
    project.id,
    project.id,
    1,
    { name: 'Home', document },
  );
  const publish = () =>
    site.publish(project.id, project.id, {
      siteSlug: `icons-${project.id.slice(0, 8)}`,
    });

  await expect(publish()).rejects.toMatchObject({ code: 'icon_missing' });

  await owner.installPlugin(project.id, lines!.id);
  const { release } = await publish();
  const html = await (await sites.get(
    releaseKey(project.id, release.id, 'index.html'),
  ))!.text();
  const { house } = readIconPack(lucide).icons;
  expect(html).toContain(
    `<svg class="icon" viewBox="0 0 24 24" role="img" aria-label="Home">${house!.body}</svg>`,
  );
  // The licenses of the packs it uses, and no others, come with it.
  expect(html).toContain(
    '<link rel="license" href="/_site/icon-licenses.txt">',
  );
  const { bytes } = await site.exportRelease(
    project.id,
    project.id,
    release.id,
  );
  const exported = unzipSync(bytes);
  const licenses = strFromU8(exported['_site/icon-licenses.txt']!);
  expect(licenses).toContain('Cole Bemis');
  expect(licenses).not.toContain('Simple Icons');
  expect(strFromU8(exported['README.md']!)).toContain('icon-licenses.txt');
});

it('keeps a pack while a page or component shows its icons', async () => {
  const { ownerId, owner, project } = await fixture();
  const pages = createPages(db, ownerId);
  const components = createComponents(db, ownerId);
  const installed = await install(owner, project.id, lines!.id);
  const other = await install(owner, project.id, logos!.id);
  const document = createPageDocument();
  const size = { mode: 'fixed' as const, value: 24 };
  document.nodes.push({
    id: 'icon',
    parentId: 'root',
    type: 'icon',
    icon: { pack: lines!.id, name: 'house' },
    label: '',
    width: size,
    height: size,
  });
  const card = {
    id: crypto.randomUUID(),
    name: 'Card',
    scope: { apps: [project.id] },
    design: document,
    props: [],
  };
  await pages.savePage(project.id, project.id, project.id, 1, {
    name: 'Home',
    document,
  });
  await components.saveComponents(project.id, 0, {
    version: 1,
    components: [card],
  });

  await expect(
    owner.removePlugin(project.id, installed.id),
  ).rejects.toMatchObject({
    code: 'plugin_in_use',
    message:
      'Its icons are still used: Home, the component Card. Change them there first, then remove it.',
  });
  // Nobody can open a page of an archived app, so it says which one it is.
  const projects = createProjects(db, ownerId);
  await projects.addPart(project.id, { kind: 'mobile' });
  await projects.archivePart(project.id, project.id, 1);
  await expect(owner.removePlugin(project.id, installed.id)).rejects.toThrow(
    /: .+ \/ Home \(archived app\), the component Card/,
  );
  await projects.restorePart(project.id, project.id, 2);
  // A pack nothing shows can go.
  await owner.removePlugin(project.id, other.id);

  await pages.savePage(project.id, project.id, project.id, 2, {
    name: 'Home',
    document: createPageDocument(),
  });
  await components.saveComponents(project.id, 1, {
    version: 1,
    components: [{ ...card, design: createPageDocument() }],
  });
  await owner.removePlugin(project.id, installed.id);
  expect(
    (await owner.listPlugins(project.id)).some((item) => item.installation),
  ).toBe(false);
});

it('keeps a pack that a page or component starts to use while it is removed', async () => {
  const { ownerId, owner, project } = await fixture();
  const installed = await install(owner, project.id, lines!.id);
  const document = createPageDocument();
  const size = { mode: 'fixed' as const, value: 24 };
  document.nodes.push({
    id: 'icon',
    parentId: 'root',
    type: 'icon',
    icon: { pack: lines!.id, name: 'house' },
    label: '',
    width: size,
    height: size,
  });
  const pages = createPages(db, ownerId);
  const components = createComponents(db, ownerId);

  /** Removes the pack, with `save` landing after its uses were looked up. */
  function removeDuring(save: () => Promise<unknown>) {
    const racing = {
      prepare: (query: string) => binding.prepare(query),
      batch: async (statements: D1PreparedStatement[]) => {
        await save();

        return binding.batch(statements);
      },
    } as unknown as D1Database;

    return createPlugins(
      createDatabase(racing).db,
      ownerId,
      bucket,
      files,
    ).removePlugin(project.id, installed.id);
  }

  await expect(
    removeDuring(() =>
      pages.savePage(project.id, project.id, project.id, 1, {
        name: 'Home',
        document,
      }),
    ),
  ).rejects.toMatchObject({ code: 'plugin_in_use' });
  await pages.savePage(project.id, project.id, project.id, 2, {
    name: 'Home',
    document: createPageDocument(),
  });
  await expect(
    removeDuring(() =>
      components.saveComponents(project.id, 0, {
        version: 1,
        components: [
          {
            id: crypto.randomUUID(),
            name: 'Card',
            scope: { apps: [project.id] },
            design: document,
            props: [],
          },
        ],
      }),
    ),
  ).rejects.toMatchObject({ code: 'plugin_in_use' });
});
