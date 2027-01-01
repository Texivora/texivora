import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  collectionItems,
  draftChanges,
  drafts,
  projectAssets,
  projectParts,
  user,
} from '@texivora/database/schema';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { maximumAssets } from '../src/services/assets';
import {
  createAssets,
  createCollections,
  createManagement,
  createProjects,
} from './helpers';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['IMAGES'],
  }),
);
const binding = await runtime.getD1Database('DB');
const bucket = (await runtime.getR2Bucket('IMAGES')) as unknown as R2Bucket;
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
      name: 'Assets test',
    })),
  );
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Assets',
  });
  const project = await createProjects(db, ownerId).createProject(
    workspace.id,
    { name: 'Gallery', description: '', start: 'web-app-with-backend' },
  );
  await db
    .insert(applicationGrants)
    .values({ applicationId: project.id, userId: clientId, role: 'viewer' });
  const executionId = crypto.randomUUID();

  return {
    project,
    ownerId,
    clientId,
    executionId,
    owner: createAssets(db, ownerId, bucket, executionId),
    client: createAssets(db, clientId, bucket),
    stranger: createAssets(db, strangerId, bucket),
  };
}

function upload(name = 'Hero') {
  return {
    name,
    bytes: new TextEncoder().encode(`${name} bytes`),
    contentType: 'image/png',
    width: 1200,
    height: 800,
  };
}

async function auditCount(projectId: string, operation: string) {
  const rows = await db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.applicationId, projectId),
        eq(auditEvents.operation, operation),
      ),
    );

  return rows.length;
}

it('stores uploads for owners, readable by the project’s clients', async () => {
  const { owner, client, stranger, project } = await fixture();

  const first = await owner.uploadAsset(project.id, upload('First'));
  const second = await owner.uploadAsset(project.id, upload('Second'));

  expect(first).toMatchObject({
    name: 'First',
    contentType: 'image/png',
    size: 'First bytes'.length,
    width: 1200,
    height: 800,
  });
  expect(
    (await client.listAssets(project.id)).map((asset) => asset.id),
  ).toEqual(
    // Newest first; uploads in the same millisecond fall back to the ID.
    [first, second]
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          b.id.localeCompare(a.id),
      )
      .map((asset) => asset.id),
  );
  expect(await (await client.readAsset(project.id, first.id))?.text()).toBe(
    'First bytes',
  );
  expect(await auditCount(project.id, 'project_asset.uploaded')).toBe(2);
  await expect(stranger.listAssets(project.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await expect(stranger.readAsset(project.id, first.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
  await expect(client.uploadAsset(project.id, upload())).rejects.toMatchObject({
    code: 'access_denied',
  });
});

it('keeps an asset of one project out of another', async () => {
  const { owner, project } = await fixture();
  const other = await fixture();
  const asset = await other.owner.uploadAsset(other.project.id, upload());

  expect(await owner.readAsset(project.id, asset.id)).toBeNull();
  await expect(owner.deleteAsset(project.id, asset.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
});

it('deletes for owners only, keeping the record and freeing the bytes', async () => {
  const { owner, client, project } = await fixture();
  const asset = await owner.uploadAsset(project.id, upload());
  const [stored] = await db
    .select()
    .from(projectAssets)
    .where(eq(projectAssets.id, asset.id));
  expect(await bucket.get(stored?.key ?? '')).not.toBeNull();

  await expect(client.deleteAsset(project.id, asset.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
  expect(await owner.deleteAsset(project.id, asset.id)).toEqual({
    deleted: true,
  });

  expect(await owner.listAssets(project.id)).toEqual([]);
  expect(await owner.readAsset(project.id, asset.id)).toBeNull();
  await expect(owner.deleteAsset(project.id, asset.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
  expect(await auditCount(project.id, 'project_asset.deleted')).toBe(1);

  const [record] = await db
    .select()
    .from(projectAssets)
    .where(eq(projectAssets.id, asset.id));
  expect(record?.deletedAt).toBeInstanceOf(Date);
  expect(await bucket.get(record?.key ?? '')).toBeNull();
});

/** A collection with an image field, and the images of its items by name. */
async function withItems({
  owner,
  ownerId,
  project,
}: Awaited<ReturnType<typeof fixture>>) {
  const [backend] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, project.id),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const collections = createCollections(db, ownerId);
  const [title, cover] = [crypto.randomUUID(), crypto.randomUUID()];
  const titleField = { id: title, name: 'Title', type: 'text' };
  const { id, revision } = await collections.createCollection(
    project.id,
    backend!.id,
    {
      name: 'Projects',
      fields: [titleField, { id: cover, name: 'Cover', type: 'image' }],
    },
  );

  /** Adds an item, and its image to the library, both under one name. */
  async function add(
    name: string,
    environment: 'live' | 'development',
    publish = false,
  ) {
    const image = await owner.uploadAsset(project.id, upload(name));
    const item = await collections.createItem(
      project.id,
      backend!.id,
      id,
      environment,
      { values: { [title]: name, [cover]: image.id }, publish },
    );

    return { image, item };
  }

  return {
    add,
    saveCover: (
      item: { id: string; revision: number },
      name: string,
      assetId: string,
    ) =>
      collections.saveItem(
        project.id,
        backend!.id,
        id,
        'live',
        item.id,
        item.revision,
        { values: { [title]: name, [cover]: assetId } },
      ),
    clearCover: (item: { id: string; revision: number }, name: string) =>
      collections.saveItem(
        project.id,
        backend!.id,
        id,
        'live',
        item.id,
        item.revision,
        { values: { [title]: name } },
      ),
    removeCoverField: () =>
      collections.saveCollection(project.id, backend!.id, id, revision, {
        name: 'Projects',
        fields: [titleField],
      }),
  };
}

async function usesByName(
  library: ReturnType<typeof createAssets>,
  id: string,
) {
  return Object.fromEntries(
    (await library.listAssets(id)).map(
      ({ name, uses, hasHiddenUses, isFullyChecked }) => [
        name,
        {
          uses: uses.map((use) =>
            use.kind === 'item'
              ? `${use.collection} · ${use.item} (${use.heldBy})`
              : use.kind,
          ),
          hasHiddenUses,
          isFullyChecked,
        },
      ],
    ),
  );
}

it('finds images in every version of an item, and names only what someone can see', async () => {
  const project = await fixture();
  const { owner, client } = project;
  const { id } = project.project;
  const { add, clearCover, removeCoverField } = await withItems(project);
  await add('Sample', 'development');
  await add('Draft', 'live');
  const published = await add('Published', 'live', true);
  // Sites still show what the draft does not have any more.
  await clearCover(published.item, 'Published');
  await owner.uploadAsset(id, upload('Unused'));

  function known(...uses: string[]) {
    return { uses, hasHiddenUses: false, isFullyChecked: true };
  }

  const hidden = { ...known(), hasHiddenUses: true };

  expect(await usesByName(owner, id)).toEqual({
    Sample: known('Projects · Sample (values)'),
    Draft: known('Projects · Draft (values)'),
    Published: known('Projects · Published (published)'),
    Unused: known(),
  });
  expect(await usesByName(client, id)).toEqual({
    Sample: hidden,
    Draft: hidden,
    Published: known('Projects · Published (published)'),
    Unused: known(),
  });
  await expect(owner.deleteAsset(id, published.image.id)).rejects.toMatchObject(
    {
      code: 'asset_in_use',
      details: { places: ['Projects · Published'] },
    },
  );

  // A removed field can come back with its values, but shows nowhere.
  await removeCoverField();
  expect(await usesByName(owner, id)).toMatchObject({
    Published: known('Projects · Published (removed-field)'),
  });
  await owner.deleteAsset(id, published.image.id);
});

it('keeps an image when a collection item saves it between the usage scan and deletion', async () => {
  const fixtureData = await fixture();
  const { owner, project } = fixtureData;
  const image = await owner.uploadAsset(project.id, upload());
  const { add, saveCover } = await withItems(fixtureData);
  const { item } = await add('Existing', 'live');
  const withConcurrentSave = new Proxy(binding, {
    get(target, property) {
      if (property === 'batch') {
        return async (statements: D1PreparedStatement[]) => {
          await saveCover(item, 'Existing', image.id);

          return target.batch(statements);
        };
      }

      const value = Reflect.get(target, property);

      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const deleting = createAssets(
    createDatabase(withConcurrentSave).db,
    fixtureData.ownerId,
    bucket,
  );

  await expect(
    deleting.deleteAsset(project.id, image.id),
  ).rejects.toMatchObject({ code: 'asset_in_use' });
  expect(await owner.readAsset(project.id, image.id)).not.toBeNull();
  expect(await auditCount(project.id, 'project_asset.deleted')).toBe(0);
});

it('counts the drafts of others as uses, without saying what is in them', async () => {
  const { owner, client, clientId, project } = await fixture();
  const image = await owner.uploadAsset(project.id, upload());
  const draftId = crypto.randomUUID();
  await db.insert(drafts).values({
    id: draftId,
    applicationId: project.id,
    ownerId: clientId,
    agentId: 'agent',
    expiresAt: new Date(Date.now() + 60_000),
  });
  await db.insert(draftChanges).values({
    draftId,
    kind: 'item',
    resourceId: crypto.randomUUID(),
    revision: 1,
    document: JSON.stringify({ values: { cover: image.id } }),
  });

  expect(await usesByName(owner, project.id)).toMatchObject({
    Hero: { uses: [], hasHiddenUses: true },
  });
  expect(await usesByName(client, project.id)).toMatchObject({
    Hero: { uses: ['draft'], hasHiddenUses: false },
  });
  await expect(owner.deleteAsset(project.id, image.id)).rejects.toMatchObject({
    code: 'asset_in_use',
    details: { places: ['Someone else’s draft'] },
  });
});

it('tells nobody about an item of another project that names their image', async () => {
  const mine = await fixture();
  const other = await fixture();
  const image = await mine.owner.uploadAsset(mine.project.id, upload());
  const { item } = await (await withItems(other)).add('Theirs', 'live');
  const values = JSON.stringify({ [crypto.randomUUID()]: image.id });
  await db
    .update(collectionItems)
    .set({ draft: values })
    .where(eq(collectionItems.id, item.id));

  expect(await usesByName(mine.owner, mine.project.id)).toEqual({
    Hero: { uses: [], hasHiddenUses: false, isFullyChecked: true },
  });
  await expect(mine.owner.listAssets(other.project.id)).rejects.toMatchObject({
    code: 'access_denied',
  });
});

async function fillLibrary(projectId: string, actorId: string, count: number) {
  const rows = Array.from({ length: count }, (_, index) => ({
    id: crypto.randomUUID(),
    applicationId: projectId,
    key: `projects/${projectId}/assets/${index}`,
    name: `Image ${index}`,
    contentType: 'image/png',
    size: 1,
    width: 1,
    height: 1,
    actorId,
  }));

  // D1 limits bound parameters per statement, so insert in small batches.
  for (let start = 0; start < rows.length; start += 8) {
    await db.insert(projectAssets).values(rows.slice(start, start + 8));
  }
}

it('gives the last free place to one of two uploads and says why to the other', async () => {
  const { owner, ownerId, project } = await fixture();
  await fillLibrary(project.id, ownerId, maximumAssets - 1);

  const results = await Promise.allSettled([
    owner.uploadAsset(project.id, upload('First')),
    owner.uploadAsset(project.id, upload('Second')),
  ]);

  expect(results.map((result) => result.status).sort()).toEqual([
    'fulfilled',
    'rejected',
  ]);
  expect(
    results.find((result) => result.status === 'rejected')?.reason,
  ).toMatchObject({ code: 'asset_limit' });
  expect(await auditCount(project.id, 'project_asset.uploaded')).toBe(1);
});

it('refuses uploads once a project holds the most images it can', async () => {
  const { owner, ownerId, project } = await fixture();
  const rows = Array.from({ length: maximumAssets }, (_, index) => ({
    id: crypto.randomUUID(),
    applicationId: project.id,
    key: `projects/${project.id}/assets/${index}`,
    name: `Image ${index}`,
    contentType: 'image/png',
    size: 1,
    width: 1,
    height: 1,
    actorId: ownerId,
  }));

  // D1 limits bound parameters per statement, so insert in small batches.
  for (let start = 0; start < rows.length; start += 8) {
    await db.insert(projectAssets).values(rows.slice(start, start + 8));
  }

  await expect(owner.uploadAsset(project.id, upload())).rejects.toMatchObject({
    code: 'asset_limit',
  });
  expect(await auditCount(project.id, 'project_asset.uploaded')).toBe(0);
});
