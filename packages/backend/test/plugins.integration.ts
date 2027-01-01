import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  pluginInstallations,
  user,
  workspacePlugins,
} from '@texivora/database/schema';
import { createPageDocument, releaseKey } from '@texivora/kernel';
import { eq, sql } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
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
const migrations = new URL('../../database/d1-migrations/', import.meta.url);

async function migrate(filename: string) {
  const statements = (await readFile(new URL(filename, migrations), 'utf8'))
    .split('--> statement-breakpoint')
    .map((value) => value.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await binding.prepare(statement).run();
  }
}

beforeAll(async () => {
  const filenames = (await readdir(migrations)).filter((name) =>
    name.endsWith('.sql'),
  );

  for (const filename of filenames.sort()) {
    await migrate(filename);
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
    owner: createPlugins(db, ownerId, bucket),
    viewer: createPlugins(db, viewerId, bucket),
    stranger: createPlugins(db, strangerId, bucket),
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

/** Adds a pack of one icon to a project that has none, and installs it there. */
async function addPack(ownerId: string, projectId: string, name = 'Shapes') {
  const packs = createIconPacks(db, ownerId, bucket);
  const { pluginId } = await packs.startPack(projectId, {
    ...newPack(1),
    name,
    origin: `iconify:${name.toLowerCase()}`,
  });

  await packs.storeIcons(projectId, pluginId, {
    file: 0,
    icons: drawnIcons(1),
  });
  await packs.finishPack(projectId, pluginId, {
    names: ['icon-0'],
    aliases: {},
    license: `${name} by Someone`,
  });

  const [installation] = await db
    .select({ id: pluginInstallations.id })
    .from(pluginInstallations)
    .where(eq(pluginInstallations.pluginId, pluginId));

  return { pluginId, installationId: installation!.id };
}

/** The plugins that the workspace has, without those that come with Texivora. */
async function listOwn(
  plugins: ReturnType<typeof createPlugins>,
  projectId: string,
) {
  return (await plugins.listPlugins(projectId)).filter(
    ({ name }) => name !== 'Theme toggle',
  );
}

it('installs a pinned version once and removes it', async () => {
  const { ownerId, owner, viewer, project } = await fixture();
  const { pluginId, installationId } = await addPack(ownerId, project.id);
  expect(await owner.listPlugins(project.id)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'Theme toggle', isIncluded: true }),
      expect.objectContaining({ id: pluginId, isIncluded: false }),
    ]),
  );

  await owner.removePlugin(project.id, installationId);
  expect((await listOwn(owner, project.id))[0]!.installation).toBe(undefined);
  const installed = await install(owner, project.id, pluginId);
  expect(installed).toMatchObject({ version: '1.0.0' });
  expect(await install(owner, project.id, pluginId)).toEqual(installed);
  expect(await listOwn(viewer, project.id)).toMatchObject([
    { name: 'Shapes', installation: installed },
  ]);
  expect(
    (
      await db
        .select()
        .from(auditEvents)
        .where(eq(auditEvents.applicationId, project.id))
    )
      .map((event) => event.operation)
      .filter((operation) => operation.startsWith('plugin.')),
  ).toEqual(['plugin.removed', 'plugin.installed']);
});

it('refuses people who cannot design the project', async () => {
  const { ownerId, viewer, stranger, project } = await fixture();
  const other = await fixture();
  const { pluginId, installationId } = await addPack(ownerId, project.id);
  const denied = { code: 'access_denied' };

  await expect(listOwn(stranger, project.id)).rejects.toMatchObject(denied);

  for (const person of [viewer, stranger]) {
    await expect(
      person.installPlugin(project.id, pluginId),
    ).rejects.toMatchObject(denied);
    await expect(
      person.removePlugin(project.id, installationId),
    ).rejects.toMatchObject(denied);
  }

  // An installation belongs to its own project.
  await expect(
    other.owner.removePlugin(other.project.id, installationId),
  ).rejects.toMatchObject(denied);
});

it('leaves plugins that it does not manage alone', async () => {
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
  expect(await listOwn(owner, project.id)).toHaveLength(0);

  await store(1, drawnIcons(50, 200));
  await packs.finishPack(project.id, pluginId, contents);
  const added = (await listOwn(viewer, project.id)).at(-1)!;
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
  expect(await listOwn(other.owner, other.project.id)).toHaveLength(0);
  const installed = await install(owner, second.id, pluginId);
  expect(await install(owner, second.id, pluginId)).toEqual(installed);

  // It can be deleted once no project has it.
  await owner.removePlugin(project.id, added.installation!.id);
  await expect(own.deletePlugin(project.id, pluginId)).rejects.toThrow(
    'Second',
  );
  await owner.removePlugin(second.id, installed.id);
  await own.deletePlugin(project.id, pluginId);
  expect(await listOwn(owner, project.id)).toHaveLength(0);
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
    details: {
      name: 'Brand',
      about: { description: '' },
      author: { plugin: 'Plugins', icons: 'Studio North' },
      icons: {
        license: { name: 'Bought', url: 'https://example.com/terms' },
      },
    },
    projects: [project.id],
  };
  const change = (more: Partial<typeof changes>, projectId = project.id) =>
    own.changePlugin(projectId, pluginId, { ...changes, ...more });
  const find = async (plugins: typeof owner, projectId: string) =>
    (await listOwn(plugins, projectId)).find(({ id }) => id === pluginId);

  await change({});
  expect(await find(owner, project.id)).toMatchObject({
    name: 'Brand',
    description: '1 icon by Studio North.',
    offered: true,
    editable: { projects: [project.id] },
    // Their workspace made the plugin, whoever drew its icons.
    authors: [{ name: 'Plugins' }, { name: 'Studio North' }],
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

  // Only new icons change how many it has, not someone who says so.
  await expect(
    change({
      details: {
        ...changes.details,
        icons: { ...changes.details.icons, count: 9 },
      } as never,
    }),
  ).rejects.toMatchObject({ _tag: 'InvalidInputError' });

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
  const { installation } = (await listOwn(owner, project.id)).at(-1)!;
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
  expect((await listOwn(viewer, project.id)).at(-1)).toMatchObject({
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
  const details = { name: 'Ours', about: { description: 'For buttons' } };
  const { license } = newPack(1);

  for (const credits of [{ author: { icons: 'Us' } }, { icons: { license } }]) {
    await expect(
      own.changePlugin(project.id, pluginId, {
        details: { ...details, ...credits },
        projects: null,
      }),
    ).rejects.toMatchObject({ _tag: 'InvalidInputError' });
  }

  // Nor can its icons be other ones than were published.
  await expect(
    packs.startIconChange(project.id, pluginId, {
      version: '1.0.0',
      icons: 1,
      samples: {},
    }),
  ).rejects.toMatchObject({ code: 'access_denied' });
  await own.changePlugin(project.id, pluginId, { details, projects: null });
  expect((await listOwn(owner, project.id)).at(-1)).toMatchObject({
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

  const { installationId } = await addPack(ownerId, project.id);
  const [pack] = await icons.listIcons(project.id);
  const file = { pack: pack!.id, digest: pack!.digest, file: 0 };
  expect(await icons.readIcons(project.id, file)).toEqual(drawnIcons(1));
  await expect(icons.listIcons(other.project.id)).rejects.toMatchObject({
    code: 'access_denied',
  });

  // The files stay for other projects, but not for this one.
  await owner.removePlugin(project.id, installationId);
  expect(await icons.readIcons(project.id, file)).toBeNull();
});

it('publishes the icons a page shows, and refuses ones without a pack', async () => {
  const { ownerId, owner, project } = await fixture();
  const { pluginId, installationId } = await addPack(ownerId, project.id);
  await addPack(ownerId, project.id, 'Logos');
  await owner.removePlugin(project.id, installationId);
  const site = createSites(db, ownerId, sites, crypto.randomUUID(), bucket);
  const document = createPageDocument();
  const size = { mode: 'fixed' as const, value: 24 };
  document.nodes.push({
    id: 'icon',
    parentId: 'root',
    type: 'icon',
    icon: { pack: pluginId, name: 'icon-0' },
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

  await owner.installPlugin(project.id, pluginId);
  const { release } = await publish();
  const html = await (await sites.get(
    releaseKey(project.id, release.id, 'index.html'),
  ))!.text();
  expect(html).toContain(
    `<svg class="icon" viewBox="0 0 24 24" role="img" aria-label="Home">${drawnIcons(1)['icon-0']!.body}</svg>`,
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
  expect(licenses).toContain('Shapes by Someone');
  expect(licenses).not.toContain('Logos');
  expect(strFromU8(exported['README.md']!)).toContain('icon-licenses.txt');
});

it('publishes an action of a plugin while the project has it', async () => {
  const { ownerId, owner, project } = await fixture();
  const site = createSites(db, ownerId, sites, crypto.randomUUID(), bucket);
  // As projects and pages have saved them, so none of these may change.
  const toggle = '04681cd5-bbb9-458a-ad5e-b558c5611fb7';
  const savedVersion = '0.1.0';
  const document = createPageDocument();
  document.nodes.push({
    id: 'toggle',
    parentId: 'root',
    type: 'text',
    variant: 'paragraph',
    text: 'Theme',
    links: {
      text: [
        'Other ',
        {
          words: 'colors',
          action: {
            type: 'plugin',
            plugin: toggle,
            action: 'toggleTheme',
          },
        },
        ' and ',
        {
          words: 'more',
          action: {
            type: 'plugin',
            plugin: toggle,
            action: 'cycleTheme',
          },
        },
      ],
    },
    width: { mode: 'hug' },
    height: { mode: 'hug' },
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
      siteSlug: `toggle-${project.id.slice(0, 8)}`,
    });

  await expect(publish()).rejects.toMatchObject({
    code: 'plugin_action_missing',
  });

  const { id } = await install(owner, project.id, toggle);
  const [installation] = await db
    .select({ digest: pluginInstallations.artifactDigest })
    .from(pluginInstallations)
    .where(eq(pluginInstallations.id, id));
  expect(installation?.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
  await publish();

  await db
    .update(pluginInstallations)
    .set({ artifactDigest: `sha256:${'0'.repeat(64)}` })
    .where(eq(pluginInstallations.id, id));
  await expect(publish()).rejects.toMatchObject({
    code: 'plugin_action_missing',
  });

  // Installations created before content digests still use their pinned version.
  await db
    .update(pluginInstallations)
    .set({
      releaseVersion: savedVersion,
      artifactDigest: `texivora:${savedVersion}`,
    })
    .where(eq(pluginInstallations.id, id));
  const { release } = await publish();
  const html = await (await sites.get(
    releaseKey(project.id, release.id, 'index.html'),
  ))!.text();
  expect(html).toContain('data-schemes="light dark">colors</button>');
  expect(html).toContain('data-schemes="light dark system">more</button>');
  await expect(owner.removePlugin(project.id, id)).rejects.toMatchObject({
    code: 'plugin_in_use',
  });

  // It does what the installed version did, never what another one does.
  await db
    .update(pluginInstallations)
    .set({ releaseVersion: '0.0.1', artifactDigest: 'texivora:0.0.1' })
    .where(eq(pluginInstallations.id, id));
  await expect(publish()).rejects.toMatchObject({
    code: 'plugin_action_missing',
  });

  await createPages(db, ownerId).savePage(
    project.id,
    project.id,
    project.id,
    2,
    { name: 'Home', document: createPageDocument() },
  );
  await owner.removePlugin(project.id, id);
});

it('keeps a pack while a page or component shows its icons', async () => {
  const { ownerId, owner, project } = await fixture();
  const pages = createPages(db, ownerId);
  const components = createComponents(db, ownerId);
  const { pluginId, installationId } = await addPack(ownerId, project.id);
  const other = await addPack(ownerId, project.id, 'Logos');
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
    owner.removePlugin(project.id, installationId),
  ).rejects.toMatchObject({
    code: 'plugin_in_use',
    message:
      'It is still used: Home, the component Card. Change them there first, then remove it.',
  });
  // Nobody can open a page of an archived app, so it says which one it is.
  const projects = createProjects(db, ownerId);
  await projects.addPart(project.id, { kind: 'mobile' });
  await projects.archivePart(project.id, project.id, 1);
  await expect(owner.removePlugin(project.id, installationId)).rejects.toThrow(
    /: .+ \/ Home \(archived app\), the component Card/,
  );
  await projects.restorePart(project.id, project.id, 2);
  // A pack nothing shows can go.
  await owner.removePlugin(project.id, other.installationId);

  await pages.savePage(project.id, project.id, project.id, 2, {
    name: 'Home',
    document: createPageDocument(),
  });
  await components.saveComponents(project.id, 1, {
    version: 1,
    components: [{ ...card, design: createPageDocument() }],
  });
  await owner.removePlugin(project.id, installationId);
  expect(
    (await listOwn(owner, project.id)).some((item) => item.installation),
  ).toBe(false);
});

it('keeps a pack that a page or component starts to use while it is removed', async () => {
  const { ownerId, owner, project } = await fixture();
  const { pluginId, installationId } = await addPack(ownerId, project.id);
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
    ).removePlugin(project.id, installationId);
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

it('forgets a pack that is not sent to the end', async () => {
  const { ownerId, viewer, project } = await fixture();
  const other = await fixture();
  const packs = createIconPacks(db, ownerId, bucket);
  const { pluginId } = await packs.startPack(project.id, newPack(1));
  await packs.storeIcons(project.id, pluginId, {
    file: 0,
    icons: drawnIcons(1),
  });
  const [plugin] = await db
    .select()
    .from(workspacePlugins)
    .where(eq(workspacePlugins.id, pluginId));
  const prefix = `plugins/${plugin!.digest.replace('sha256:', '')}`;

  for (const projectId of [project.id, other.project.id]) {
    await expect(
      createIconPacks(db, other.ownerId, bucket).discardPack(
        projectId,
        pluginId,
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
  }

  expect((await bucket.list({ prefix })).objects).toHaveLength(1);
  await packs.discardPack(project.id, pluginId);
  expect((await bucket.list({ prefix })).objects).toHaveLength(0);

  // One that is finished meanwhile stays whole.
  const finished = await packs.startPack(project.id, {
    ...newPack(1),
    origin: 'iconify:late',
  });
  await packs.storeIcons(project.id, finished.pluginId, {
    file: 0,
    icons: drawnIcons(1),
  });
  const racing = {
    prepare: (query: string) => binding.prepare(query),
    batch: async (statements: D1PreparedStatement[]) => {
      await packs.finishPack(project.id, finished.pluginId, {
        names: ['icon-0'],
        aliases: {},
        license: 'MIT',
      });

      return binding.batch(statements);
    },
  } as unknown as D1Database;
  await expect(
    createIconPacks(createDatabase(racing).db, ownerId, bucket).discardPack(
      project.id,
      finished.pluginId,
    ),
  ).rejects.toMatchObject({ code: 'access_denied' });
  expect(
    await createIcons(db, ownerId, bucket).listIcons(project.id),
  ).toMatchObject([{ id: finished.pluginId }]);

  // One that was added stays, and can be added after a try that was given up.
  const added = await addPack(ownerId, project.id);
  await expect(
    packs.discardPack(project.id, added.pluginId),
  ).rejects.toMatchObject({ code: 'access_denied' });
  expect(await listOwn(viewer, project.id)).toHaveLength(2);
});

it('keeps the packs that came with Texivora in projects that have them', async () => {
  const { ownerId, owner, project } = await fixture();
  const pluginId = '83a4a6cf-1069-4214-90ba-68e89505aff6';
  const digest = `sha256:${crypto.randomUUID()}`;
  const other = await createProjects(db, ownerId).createProject(
    project.workspaceId,
    { name: 'Other', description: '', start: 'website' },
  );
  const own = await addPack(ownerId, project.id);
  const folder = `plugins/${digest.replace('sha256:', '')}`;
  await bucket.put(`${folder}/icons-0.json`, JSON.stringify(drawnIcons(1)));
  await bucket.put(
    `${folder}/index.json`,
    JSON.stringify({
      iconsPerFile: 200,
      names: ['icon-0'],
      aliases: {},
      license: 'ISC',
    }),
  );
  await db.insert(pluginInstallations).values({
    id: crypto.randomUUID(),
    applicationId: project.id,
    pluginId,
    releaseVersion: '0.1.0',
    artifactDigest: digest,
  });

  const [first, second] = (await listOwn(owner, project.id)).sort((one, two) =>
    one.name.localeCompare(two.name),
  );
  expect(first).toMatchObject({
    id: pluginId,
    name: 'Lucide',
    editable: undefined,
    installation: { version: '0.1.0' },
  });
  expect(first!.drawings.house).toBeDefined();
  expect(second!.id).toBe(own.pluginId);
  const icons = createIcons(db, ownerId, bucket);
  const { licenses } = await icons.drawings(project.id, [
    { pack: pluginId, name: 'icon-0' },
  ]);
  expect(licenses).toEqual([{ pack: 'Lucide', text: 'ISC' }]);

  // Other projects use the open pack, and so does this one from then on.
  expect(await listOwn(owner, other.id)).toMatchObject([{ id: own.pluginId }]);
  await expect(owner.installPlugin(other.id, pluginId)).rejects.toMatchObject({
    code: 'access_denied',
  });

  // The workspace's own copy hides behind it, until every project has that.
  const copy = await addPack(ownerId, other.id, 'Lucide');
  expect(await listOwn(owner, project.id)).toHaveLength(2);
  await owner.installForWorkspace(other.id, copy.pluginId);
  const both = (await listOwn(owner, project.id)).filter(
    ({ name }) => name === 'Lucide',
  );
  expect(both.map(({ origin }) => origin).sort()).toEqual([
    'iconify:lucide',
    null,
  ]);
  const everywhere = both.find(({ id }) => id === copy.pluginId)!;
  await owner.removePlugin(project.id, everywhere.installation!.id);
  await owner.removePlugin(other.id, copy.installationId);
  await createWorkspacePlugins(db, ownerId, bucket).deletePlugin(
    other.id,
    copy.pluginId,
  );

  await owner.removePlugin(project.id, first!.installation!.id);
  expect(await listOwn(owner, project.id)).toMatchObject([
    { id: own.pluginId },
  ]);
});

it('lets packs from before plugins could be edited be edited like new ones', async () => {
  const { ownerId, owner, project } = await fixture();
  const open = await addPack(ownerId, project.id);
  const brought = await addPack(ownerId, project.id, 'Brand');
  const late = await addPack(ownerId, project.id, 'Late');

  const store = (
    pluginId: string,
    origin: string | null,
    author: string | null,
    description: string,
  ) => {
    const definition = JSON.stringify({
      type: 'assets',
      name: 'Before',
      about: { category: 'Icons', description },
      icons: { file: './icons.json', license: newPack(1).license },
    });

    return db.run(
      sql`UPDATE workspace_plugins SET origin = ${origin}, author = ${author}, icons = 1200, definition = ${definition} WHERE id = ${pluginId}`,
    );
  };

  // Their author had a column of its own, which is gone by now.
  await db.run(sql`ALTER TABLE workspace_plugins ADD author text`);
  // The first ones only named their author in the description made for them.
  await store(open.pluginId, 'iconify:before', null, '1,200 icons by Someone.');
  await store(brought.pluginId, null, 'Us', 'For buttons');
  await migrate('0050_plugin_editing.sql');
  // One that the Studio before it added while it was still live.
  await store(late.pluginId, null, 'Late', '1,200 icons by Late.');
  await migrate('0051_unused_plugin_records.sql');
  await migrate('0052_plugin_authors.sql');

  const plugins = await listOwn(owner, project.id);

  const find = (pluginId: string) => {
    const { description, editable } = plugins.find(
      ({ id }) => id === pluginId,
    )!;

    return { description, ...JSON.parse(editable!.definition) };
  };

  expect(find(open.pluginId)).toMatchObject({
    description: '1,200 icons by Someone.',
    author: { plugin: 'Texivora', icons: 'Someone' },
    // The list it was stored with, as the edits that took its place.
    edits: { name: true, about: { description: true } },
    about: { category: 'Icons' },
    icons: { count: 1200 },
  });
  expect(find(open.pluginId).about.description).toBeUndefined();
  expect(find(brought.pluginId)).toMatchObject({
    description: 'For buttons',
    author: { plugin: 'Plugins', icons: 'Us' },
    edits: { name: true, author: true, icons: { count: true } },
  });
  expect(find(late.pluginId)).toMatchObject({
    description: '1,200 icons by Late.',
    author: { plugin: 'Plugins', icons: 'Late' },
  });
  expect(find(late.pluginId).about.description).toBeUndefined();
});

it('installs a plugin once for every project of a workspace', async () => {
  const { ownerId, project, owner, viewer } = await fixture();
  const other = await fixture();
  const second = await createProjects(db, ownerId).createProject(
    project.workspaceId,
    { name: 'Second', description: '', start: 'website' },
  );
  const denied = { code: 'access_denied' };
  const { pluginId, installationId } = await addPack(ownerId, project.id);
  const change = createWorkspacePlugins(db, ownerId, bucket);
  const installationIn = async (
    projectId: string,
    plugins: ReturnType<typeof createPlugins> = owner,
  ) =>
    (await plugins.listPlugins(projectId)).find(({ id }) => id === pluginId)
      ?.installation;

  const designerId = crypto.randomUUID();
  await db.insert(user).values({
    id: designerId,
    email: `${designerId}@example.test`,
    name: 'Designer',
  });
  await db.insert(applicationGrants).values({
    applicationId: second.id,
    userId: designerId,
    role: 'designer',
  });
  const designer = createPlugins(db, designerId, bucket);

  // Only the owner does, and only with what their own workspace has.
  await expect(
    designer.installForWorkspace(second.id, pluginId),
  ).rejects.toMatchObject(denied);
  await expect(
    other.owner.installForWorkspace(other.project.id, pluginId),
  ).rejects.toMatchObject(denied);

  await owner.installForWorkspace(project.id, pluginId);
  await owner.installForWorkspace(second.id, pluginId);
  const everywhere = await installationIn(project.id);
  expect(everywhere).toMatchObject({ version: '1.0.0', forWorkspace: true });
  const third = await createProjects(db, ownerId).createProject(
    project.workspaceId,
    { name: 'Third', description: '', start: 'website' },
  );
  expect(await installationIn(second.id, designer)).toEqual(everywhere);
  expect(await installationIn(third.id)).toEqual(everywhere);
  expect(await installationIn(project.id, viewer)).toEqual(everywhere);
  expect(await installationIn(other.project.id, other.owner)).toBeUndefined();
  expect(
    await createIcons(db, ownerId, bucket).listIcons(third.id),
  ).toMatchObject([{ id: pluginId }]);

  // It cannot be deleted while all of them have it.
  await expect(change.deletePlugin(project.id, pluginId)).rejects.toMatchObject(
    { code: 'workspace_plugin_failed' },
  );

  // Nor by a Studio from before this, which does not look for it.
  await expect(
    db.delete(workspacePlugins).where(eq(workspacePlugins.id, pluginId)),
  ).rejects.toThrow();

  // It stays while any project shows it, which the person hears by name.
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
  await createPages(db, ownerId).savePage(second.id, second.id, second.id, 1, {
    name: 'Home',
    document,
  });
  await expect(
    designer.removePlugin(second.id, everywhere!.id),
  ).rejects.toMatchObject(denied);
  await expect(
    owner.removePlugin(project.id, everywhere!.id),
  ).rejects.toMatchObject({
    code: 'workspace_plugin_failed',
    message: expect.stringContaining('Second'),
  });
  await createPages(db, ownerId).savePage(second.id, second.id, second.id, 2, {
    name: 'Home',
    document: createPageDocument(),
  });
  await owner.removePlugin(project.id, everywhere!.id);

  // The project that had it before still does.
  expect(await installationIn(project.id)).toMatchObject({
    id: installationId,
    forWorkspace: false,
  });
  expect(await installationIn(second.id)).toBeUndefined();
});
