import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import { sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it } from 'vite-plus/test';
import { createPrivateBackend } from '../src/private';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
    r2Buckets: ['WORKSPACE_IMAGES'],
  }),
);
const origin = 'https://studio.example.test';
const binding = await runtime.getD1Database('DB');
const environment = {
  DB: binding,
  WORKSPACE_IMAGES: (await runtime.getR2Bucket(
    'WORKSPACE_IMAGES',
  )) as unknown as R2Bucket,
  BETTER_AUTH_SECRET: crypto.randomUUID(),
  BETTER_AUTH_URL: origin,
  AUTH_IP_SOURCE: 'cloudflare',
  SIGNUP_MODE: 'open',
  SIGNUP_OWNER_EMAIL: 'owner@example.test',
};
const backend = createPrivateBackend(environment);
// A 2×1 PNG: one red pixel and one transparent one.
const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEUVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);
let cookie = '';

async function signUp(email: string) {
  const request = new Request(`${origin}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': '192.0.2.1',
      origin,
    },
    body: JSON.stringify({
      name: 'Test',
      email,
      password: 'a-long-test-password',
    }),
  });
  // Cloudflare adds this to every request it receives.
  const response = await backend.handleAuth(Object.assign(request, { cf: {} }));
  expect(response.status).toBe(200);

  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

beforeAll(async () => {
  const { db } = createDatabase(binding);
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.run(sql.raw(statement));
    }
  }

  cookie = await signUp('owner@example.test');
});
afterAll(() => runtime.dispose());

it('uploads an image and serves it without letting the browser keep it', async () => {
  const operations = backend.operations({
    executionId: crypto.randomUUID(),
    headers: new Headers({ cookie }),
  });
  const workspace = await operations.workspaces.save({
    value: { name: 'Images' },
  });
  const project = await operations.projects.create({
    workspaceId: workspace.id,
    value: { name: 'Gallery', description: '', start: 'website' },
  });

  const uploaded = await backend.handleAssetUpload(
    new Request(`${origin}/api/projects/${project.id}/assets?name=Logo.png`, {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'image/png' },
      body: png,
    }),
    project.id,
  );
  expect(uploaded.status).toBe(201);
  const asset = (await uploaded.json()) as { id: string };
  expect(asset).toMatchObject({ name: 'Logo', width: 2, height: 1 });

  const read = await backend.handleAssetRead(
    new Request(`${origin}/api/projects/${project.id}/assets/${asset.id}`, {
      headers: { cookie },
    }),
    project.id,
    asset.id,
  );

  expect(read.status).toBe(200);
  expect(read.headers.get('content-type')).toBe('image/png');
  // Every read rechecks access, so revoking it or signing out takes effect.
  expect(read.headers.get('cache-control')).toBe('private, no-store');
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(png);

  // Text named like an image is refused by its bytes.
  const text = await backend.handleAssetUpload(
    new Request(`${origin}/api/projects/${project.id}/assets?name=Fake.png`, {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'image/png' },
      body: new TextEncoder().encode('not an image'),
    }),
    project.id,
  );
  expect(text.status).toBe(400);
});
