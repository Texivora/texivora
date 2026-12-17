import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import { session } from '@texivora/database/schema';
import type { GenericEndpointContext } from 'better-auth';
import { verifyPassword } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  afterAll,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import { createResetSessionCheck } from '../src/auth/password-reset';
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
const { db } = createDatabase(binding);
const send = vi.fn();
const background: Promise<unknown>[] = [];
const backend = createPrivateBackend(
  {
    DB: binding,
    WORKSPACE_IMAGES: (await runtime.getR2Bucket(
      'WORKSPACE_IMAGES',
    )) as unknown as R2Bucket,
    BETTER_AUTH_SECRET: crypto.randomUUID(),
    BETTER_AUTH_URL: origin,
    AUTH_IP_SOURCE: 'cloudflare',
    SIGNUP_MODE: 'open',
    EMAIL_DELIVERY: 'cloudflare',
    EMAIL_FROM: 'invitations@example.test',
    EMAIL: { send },
  } as Parameters<typeof createPrivateBackend>[0],
  { waitUntil: (promise) => background.push(promise) },
);
const password = 'the-first-long-password';
let address = 0;

/** An auth request as Cloudflare delivers it, from its own client address. */
function authRequest(path: string, init: RequestInit = {}) {
  address += 1;
  const request = new Request(new URL(path, `${origin}/api/auth/`), {
    ...init,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `192.0.2.${address}`,
      origin,
      ...init.headers,
    },
  });

  return backend.handleAuth(Object.assign(request, { cf: {} }));
}

function post(path: string, body: unknown, cookie?: string) {
  return authRequest(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: cookie ? { cookie } : {},
  });
}

function cookieOf(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

async function signedInUser(cookie: string) {
  const response = await authRequest('get-session', { headers: { cookie } });
  const current: { user: { email: string } } | null = await response.json();

  return current?.user.email ?? null;
}

/** Asks for a reset link and waits for its email to leave. */
async function requestReset(email: string, redirectTo?: string) {
  const response = await post('request-password-reset', {
    email,
    ...(redirectTo && { redirectTo }),
  });
  await Promise.all(background.splice(0));

  return response;
}

function sentLink() {
  const text: string = send.mock.lastCall?.[0]?.text ?? '';
  const link = /https:\/\/\S+/.exec(text)?.[0];

  if (!link) {
    throw new Error('No reset link was sent.');
  }

  return new URL(link);
}

function sentToken() {
  return new URLSearchParams(sentLink().hash.slice(1)).get('token') ?? '';
}

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    const migration = await readFile(new URL(filename, directory), 'utf8');

    for (const statement of migration.split('--> statement-breakpoint')) {
      await db.run(sql.raw(statement));
    }
  }
});

beforeEach(() => {
  send.mockReset();
  send.mockResolvedValue({ messageId: 'test' });
});

afterAll(() => runtime.dispose());

it('emails a one-time link that sets a new password and signs out everywhere', async () => {
  const email = 'reset@example.test';
  const signedUp = await post('sign-up/email', {
    name: 'Reset',
    email,
    password,
  });
  expect(signedUp.status).toBe(200);
  const oldSession = cookieOf(signedUp);
  expect(await signedInUser(oldSession)).toBe(email);

  const requested = await requestReset(email);
  expect(requested.status).toBe(200);
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.lastCall?.[0]).toMatchObject({
    to: email,
    subject: 'Reset your Texivora password',
  });

  // The link opens Studio's reset page with the token in its fragment,
  // which never reaches a server or a referrer.
  const link = sentLink();
  expect(`${link.origin}${link.pathname}${link.search}`).toBe(
    `${origin}/reset-password`,
  );
  const token = sentToken();
  expect(token).toBeTruthy();

  // Better Auth's own link, which would put the token in a query, is closed.
  const callback = await authRequest(
    `reset-password/${token}?callbackURL=${encodeURIComponent('/reset-password')}`,
  );
  expect(callback.status).toBe(404);

  const reset = await post('reset-password', {
    token,
    newPassword: 'the-second-long-password',
  });
  expect(reset.status).toBe(200);

  // Every earlier session ends, and only the new password signs in.
  expect(await signedInUser(oldSession)).toBeNull();
  expect((await post('sign-in/email', { email, password })).status).toBe(401);
  expect(
    (
      await post('sign-in/email', {
        email,
        password: 'the-second-long-password',
      })
    ).status,
  ).toBe(200);

  // The link works once.
  const again = await post('reset-password', {
    token,
    newPassword: 'a-third-long-password',
  });
  expect(again.status).toBe(400);
});

it('answers the same for an unknown address and sends nothing', async () => {
  const response = await requestReset('nobody@example.test');

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: true });
  expect(send).not.toHaveBeenCalled();
});

it('keeps a failed delivery from the requester', async () => {
  const email = 'undelivered@example.test';
  await post('sign-up/email', { name: 'Undelivered', email, password });
  send.mockRejectedValue(new Error('private provider payload'));

  const response = await requestReset(email);

  expect(response.status).toBe(200);
  expect(await response.text()).not.toContain('private provider payload');
});

it('refuses to send a link that leads away from Studio', async () => {
  const email = 'elsewhere@example.test';
  await post('sign-up/email', { name: 'Elsewhere', email, password });

  const response = await requestReset(email, 'https://attacker.example/steal');

  expect(response.status).toBe(403);
  expect(send).not.toHaveBeenCalled();
});

it('refuses short passwords and made-up tokens', async () => {
  const email = 'short@example.test';
  await post('sign-up/email', { name: 'Short', email, password });
  await requestReset(email);
  const token = sentToken();

  expect(
    (await post('reset-password', { token, newPassword: 'too-short' })).status,
  ).toBe(400);
  expect(
    (
      await post('reset-password', {
        token: 'not-a-real-token',
        newPassword: 'a-long-enough-password',
      })
    ).status,
  ).toBe(400);
});

it('removes a sign-in session saved with a password a reset just replaced', async () => {
  const email = 'racing@example.test';
  const signedUp = await post('sign-up/email', {
    name: 'Racing',
    email,
    password,
  });
  const signedUpBody: { user: { id: string } } = await signedUp.json();
  const userId = signedUpBody.user.id;
  await requestReset(email);
  await post('reset-password', {
    token: sentToken(),
    newPassword: 'the-second-long-password',
  });

  // A sign-in that checked the old password before the reset saves its
  // session after the reset revoked every session.
  async function signInSaved(attempt: string) {
    const id = crypto.randomUUID();
    await db.insert(session).values({
      id,
      token: crypto.randomUUID(),
      userId,
      expiresAt: new Date(Date.now() + 60_000),
    });
    const context = {
      path: '/sign-in/email',
      body: { email, password: attempt },
      context: { password: { verify: verifyPassword } },
    } as unknown as GenericEndpointContext;
    const checked = await createResetSessionCheck(db)
      .after({ id, userId }, context)
      .then(
        () => 'kept',
        () => 'refused',
      );
    const saved = await db
      .select({ id: session.id })
      .from(session)
      .where(eq(session.id, id))
      .get();

    return { checked, saved: Boolean(saved) };
  }

  expect(await signInSaved(password)).toEqual({
    checked: 'refused',
    saved: false,
  });
  expect(await signInSaved('the-second-long-password')).toEqual({
    checked: 'kept',
    saved: true,
  });
});
