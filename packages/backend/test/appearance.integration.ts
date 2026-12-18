import { readdir, readFile } from 'node:fs/promises';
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
const binding = await runtime.getD1Database('DB');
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
let first = '';
let second = '';

async function signUp(email: string) {
  const response = await backend.handleAuth(
    new Request(`${origin}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Test',
        email,
        password: 'a-long-test-password',
      }),
    }),
  );
  expect(response.status).toBe(200);

  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

function calls(cookie: string, executionId = crypto.randomUUID()) {
  return backend.operations({ headers: new Headers({ cookie }), executionId })
    .appearance;
}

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

  first = await signUp('appearance-first@example.test');
  second = await signUp('appearance-second@example.test');
});

afterAll(() => runtime.dispose());

it('defaults to circular, persists per account across requests, and audits each change', async () => {
  expect(await calls(first).get()).toEqual({
    iconShape: 'circle',
    canvasView: 'page',
    linkTarget: 'current',
    autosave: true,
  });
  const executionId = crypto.randomUUID();
  await calls(first, executionId).save({ iconShape: 'rounded' });
  expect(await calls(first).get()).toEqual({
    iconShape: 'rounded',
    canvasView: 'page',
    linkTarget: 'current',
    autosave: true,
  });
  expect(await calls(second).get()).toEqual({
    iconShape: 'circle',
    canvasView: 'page',
    linkTarget: 'current',
    autosave: true,
  });
  await calls(second).save({ iconShape: 'square' });
  // Each setting saves on its own and keeps the others.
  await calls(first).save({ canvasView: 'overview' });
  await calls(first).save({ linkTarget: 'new' });
  await calls(first).save({ autosave: false });
  expect(await calls(first).get()).toEqual({
    iconShape: 'rounded',
    canvasView: 'overview',
    linkTarget: 'new',
    autosave: false,
  });
  const event = await binding
    .prepare(
      'SELECT execution_id FROM user_appearance_events WHERE execution_id = ?',
    )
    .bind(executionId)
    .first();
  expect(event).toEqual({ execution_id: executionId });
  await expect(
    binding.prepare('DELETE FROM user_appearance_events').run(),
  ).rejects.toThrow('audit_append_only');
  await expect(
    binding
      .prepare('UPDATE user_appearance_events SET execution_id = ?')
      .bind('changed')
      .run(),
  ).rejects.toThrow('audit_append_only');
});

it('rejects unknown shapes and views, and attempts to supply another account identity', async () => {
  const save = calls(first).save as (input: unknown) => Promise<unknown>;
  await expect(save({ iconShape: 'triangle' })).rejects.toThrow(
    'Invalid request input.',
  );
  await expect(save({ canvasView: 'grid' })).rejects.toThrow(
    'Invalid request input.',
  );
  await expect(save({ linkTarget: 'window' })).rejects.toThrow(
    'Invalid request input.',
  );
  await expect(
    save({ iconShape: 'square', userId: 'another-user' }),
  ).rejects.toThrow('Invalid request input.');
});

it('rolls the preference back if its audit record cannot be written', async () => {
  const original = await calls(first).get();
  await binding
    .prepare(
      "CREATE TRIGGER reject_appearance_event BEFORE INSERT ON user_appearance_events BEGIN SELECT RAISE(ABORT, 'test_failure'); END",
    )
    .run();

  try {
    await expect(calls(first).save({ iconShape: 'circle' })).rejects.toThrow();
    expect(await calls(first).get()).toEqual(original);
  } finally {
    await binding.prepare('DROP TRIGGER reject_appearance_event').run();
  }
});
