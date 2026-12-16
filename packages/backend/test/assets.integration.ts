import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  projectAssets,
  user,
} from '@texivora/database/schema';
import { and, eq } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { maximumAssets } from '../src/services/assets';
import { createAssets, createManagement, createProjects } from './helpers';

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
