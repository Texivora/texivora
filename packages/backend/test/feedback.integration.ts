import { generateKeyPairSync } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import { sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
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
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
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
  SIGNUP_OWNER_EMAIL: 'Owner@example.test',
  FEEDBACK_GITHUB_WEBHOOK_SECRET:
    'test-webhook-secret-with-at-least-32-characters',
};
const github = {
  FEEDBACK_GITHUB_REPOSITORY: 'owner/repo',
  FEEDBACK_GITHUB_APP_ID: '1',
  FEEDBACK_GITHUB_INSTALLATION_ID: '2',
  FEEDBACK_GITHUB_PRIVATE_KEY: privateKey,
};
const backend = createPrivateBackend({ ...environment, ...github });
const image = new Uint8Array([255, 216, 255, 0]);
let owner = '';
let other = '';

async function signUp(email: string, target = backend, url = origin) {
  const request = new Request(`${url}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': '192.0.2.1',
      origin: url,
    },
    body: JSON.stringify({
      name: 'Test',
      email,
      password: 'a-long-test-password',
    }),
  });
  // Cloudflare adds this to every request it receives.
  const response = await target.handleAuth(Object.assign(request, { cf: {} }));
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

  owner = await signUp('owner@example.test');
  other = await signUp('other@example.test');
});

afterAll(() => runtime.dispose());

function send(cookie: string, options: { origin?: string; id?: string } = {}) {
  const form = new FormData();
  form.append('file', new File([image], 'page-1.jpg'));
  form.append(
    'report',
    JSON.stringify({
      id: options.id ?? 'a'.repeat(64),
      title: 'Title',
      type: 'Bug',
      browser: 'Test',
      screen: '1 x 1',
      pages: [
        {
          path: '/',
          notes: 'Note',
          files: [],
          pageImage: 'page-1.jpg',
          annotations: [],
        },
      ],
    }),
  );

  return new Request(`${origin}/api/feedback`, {
    method: 'POST',
    headers: { cookie, origin: options.origin ?? origin },
    body: form,
  });
}

function read(cookie: string) {
  return backend.handleFeedbackFile(
    new Request(`${origin}/api/feedback-files/x`, { headers: { cookie } }),
    'a'.repeat(64),
    'page-1.jpg',
  );
}

function mockGitHub(isFailing = false) {
  const issues: {
    number: number;
    html_url: string;
    body: string;
    state?: string;
  }[] = [];
  const mock = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => {
      const url = String(input);

      if (url.endsWith('/access_tokens')) {
        return Response.json({ token: 'token' }, { status: 201 });
      }

      if (init?.method !== 'POST') {
        return Response.json(issues);
      }

      if (isFailing) {
        return new Response('secret detail', { status: 500 });
      }

      const { body } = JSON.parse(String(init.body)) as { body: string };
      const issue = {
        number: issues.length + 1,
        html_url: 'https://github.com/owner/repo/issues/1',
        body,
      };
      issues.push(issue);

      return Response.json(issue, { status: 201 });
    });

  return { issues, restore: () => mock.mockRestore() };
}

it('shows feedback only to the owner', async () => {
  const access = (cookie: string) =>
    backend
      .operations({
        executionId: crypto.randomUUID(),
        headers: new Headers({ cookie }),
      })
      .feedback.getAccess();

  expect(await access(owner)).toEqual({ isAllowed: true });
  expect(await access(other)).toEqual({ isAllowed: false });
});

it('shows feedback to everyone signed in during local development', async () => {
  const url = 'http://localhost:3000';
  const local = createPrivateBackend({
    ...environment,
    BETTER_AUTH_URL: url,
    AUTH_IP_SOURCE: 'local',
  } as typeof environment);
  const cookie = await signUp('local@example.test', local, url);
  const access = (value: string) =>
    local
      .operations({
        executionId: crypto.randomUUID(),
        headers: new Headers({ cookie: value }),
      })
      .feedback.getAccess();

  expect(await access(cookie)).toEqual({ isAllowed: true });
  await expect(access('')).rejects.toThrow('Sign in to continue.');
});

it('refuses other users, signed-out requests and other origins', async () => {
  const fake = mockGitHub();

  try {
    const responses = [
      await backend.handleFeedback(send(other)),
      await backend.handleFeedback(send('')),
      await backend.handleFeedback(
        send(owner, { origin: 'https://evil.example' }),
      ),
    ];

    expect(responses.map((response) => response.status)).toEqual([
      403, 401, 403,
    ]);
    expect(fake.issues).toEqual([]);
  } finally {
    fake.restore();
  }
});

it('opens one issue even when the same feedback is sent twice', async () => {
  const fake = mockGitHub();

  try {
    const first = await backend.handleFeedback(send(owner));
    const second = await backend.handleFeedback(send(owner));

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(fake.issues).toHaveLength(1);
  } finally {
    fake.restore();
  }

  const file = await read(owner);

  expect(new Uint8Array(await file.arrayBuffer())).toEqual(image);
  expect((await read(other)).status).toBe(403);
  expect((await read('')).status).toBe(401);
});

it('does not retain images when a closed submission is retried', async () => {
  const fake = mockGitHub();

  try {
    expect((await backend.handleFeedback(send(owner))).status).toBe(201);
    const issue = fake.issues[0];

    if (!issue) {
      throw new Error('Expected a created issue.');
    }

    issue.state = 'closed';
    expect((await backend.handleFeedback(send(owner))).status).toBe(201);
    expect((await read(owner)).status).toBe(404);
  } finally {
    fake.restore();
  }
});

it('hides GitHub errors', async () => {
  const fake = mockGitHub(true);

  try {
    const response = await backend.handleFeedback(
      send(owner, { id: 'b'.repeat(64) }),
    );

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('secret detail');
  } finally {
    fake.restore();
  }
});

it('explains when GitHub is not connected', async () => {
  const response = await createPrivateBackend(environment).handleFeedback(
    send(owner),
  );

  expect(response.status).toBe(503);
});

async function webhook(
  payload: unknown,
  options: { signature?: string; event?: string } = {},
  target = backend,
) {
  const body = JSON.stringify(payload);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(environment.FEEDBACK_GITHUB_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)),
  );

  return target.handleFeedbackWebhook(
    new Request(`${origin}/api/feedback-webhook`, {
      method: 'POST',
      headers: {
        'x-github-event': options.event ?? 'issues',
        'x-hub-signature-256':
          options.signature ??
          `sha256=${Array.from(signature, (byte) => byte.toString(16).padStart(2, '0')).join('')}`,
      },
      body,
    }),
  );
}

it('deletes only the closed issue images and accepts repeated deliveries', async () => {
  const bucket = environment.WORKSPACE_IMAGES;
  const imageKey = `feedback/${'c'.repeat(64)}/page-1.jpg`;
  const otherKey = `feedback/${'d'.repeat(64)}/page-1.jpg`;
  const manifestKey = 'feedback-issues/owner/repo/99.json';
  await bucket.put(imageKey, image);
  await bucket.put(otherKey, image);
  await bucket.put(manifestKey, JSON.stringify([imageKey]));
  const payload = {
    action: 'closed',
    repository: { full_name: 'owner/repo' },
    issue: { number: 99, state: 'closed' },
  };

  expect((await webhook(payload, { signature: 'sha256=invalid' })).status).toBe(
    401,
  );
  expect(
    (await webhook({ ...payload, repository: { full_name: 'other/repo' } }))
      .status,
  ).toBe(204);
  expect((await webhook({ ...payload, action: 'reopened' })).status).toBe(204);
  expect(await bucket.get(imageKey)).not.toBeNull();
  expect((await webhook(payload)).status).toBe(204);
  expect(await bucket.get(imageKey)).toBeNull();
  expect(await bucket.get(manifestKey)).toBeNull();
  expect(await bucket.get(otherKey)).not.toBeNull();
  expect((await webhook(payload)).status).toBe(204);
});

it('retains the cleanup manifest when storage deletion fails', async () => {
  const bucket = environment.WORKSPACE_IMAGES;
  const manifestKey = 'feedback-issues/owner/repo/100.json';
  await bucket.put(
    manifestKey,
    JSON.stringify([`feedback/${'e'.repeat(64)}/page-1.jpg`]),
  );
  const failingBackend = createPrivateBackend({
    ...environment,
    ...github,
    WORKSPACE_IMAGES: new Proxy(bucket, {
      get(target, property) {
        if (property === 'delete') {
          return () => Promise.reject(new Error('storage unavailable'));
        }

        const value = Reflect.get(target, property);

        return typeof value === 'function' ? value.bind(target) : value;
      },
    }),
  });
  const payload = {
    action: 'closed',
    repository: { full_name: 'owner/repo' },
    issue: { number: 100, state: 'closed' },
  };

  expect((await webhook(payload, {}, failingBackend)).status).toBe(500);
  expect(await bucket.get(manifestKey)).not.toBeNull();
  expect((await webhook(payload)).status).toBe(204);
});
