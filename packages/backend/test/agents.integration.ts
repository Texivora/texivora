import { createHash, randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  agentEvents,
  applicationGrants,
  oauthClient,
  oauthRefreshToken,
  user,
} from '@texivora/database/schema';
import { and, asc, eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import { createPrivateBackend } from '../src/private';
import { createManagement, createProjects } from './helpers';
// The backend loads this on demand. Loading it here keeps that out of the first test.
import '../src/auth/agent-auth';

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
const claudeCode = 'https://claude.ai/oauth/claude-code-client-metadata';
const codex = 'https://chatgpt.com/oauth/codex/client.json';
const callback = 'http://localhost:6001/callback';
const password = 'the-first-long-password';

type Tokens = { access_token: string; refresh_token: string };

/** A request as Cloudflare delivers it, from its own client address. */
function deliver(path: string, init: RequestInit = {}) {
  const request = new Request(new URL(path, origin), {
    ...init,
    headers: {
      'cf-connecting-ip': `192.0.2.${1 + Math.floor(Math.random() * 250)}`,
      ...init.headers,
    },
  });

  return Object.assign(request, { cf: {} });
}

function post(path: string, body: unknown, cookie = '') {
  return backend.handleAuth(
    deliver(`/api/auth/${path}`, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', origin, cookie },
    }),
  );
}

function cookieOf(response: Response) {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

async function signUp() {
  const email = `${crypto.randomUUID()}@example.test`;
  const response = await post('sign-up/email', {
    name: 'Person',
    email,
    password,
  });
  const person = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
    .get();

  return { id: person!.id, email, cookie: cookieOf(response) };
}

/** Where Studio sends a browser that an agent opened. */
async function authorize({
  agent = claudeCode,
  cookie = '',
  verifier = 'v'.repeat(43),
  ...changes
}: {
  agent?: string;
  cookie?: string;
  verifier?: string;
  redirect_uri?: string;
  resource?: string;
  scope?: string;
  prompt?: string;
} = {}) {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: agent,
    redirect_uri: callback,
    scope: 'projects:read offline_access',
    state: 'agent-state',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${origin}/mcp`,
    ...changes,
  });
  const response = await backend.handleAuth(
    deliver(`/api/auth/oauth2/authorize?${query}`, {
      headers: { cookie, 'sec-fetch-mode': 'navigate' },
    }),
  );

  return {
    status: response.status,
    url: new URL(response.headers.get('location') ?? '/none', origin),
  };
}

function token(body: Record<string, string>) {
  return backend.handleAuth(
    deliver('/api/auth/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ resource: `${origin}/mcp`, ...body }),
    }),
  );
}

function refresh(agent: string, tokens: Tokens) {
  return token({
    grant_type: 'refresh_token',
    client_id: agent,
    refresh_token: tokens.refresh_token,
  });
}

/** The agent's signed request, as Studio's pages find it in their address. */
function requestIn(url: URL) {
  return url.searchParams.get('request') ?? '';
}

/** Has a person allow an agent, up to the code that the agent gets. */
async function allow(cookie: string, agent = claudeCode) {
  const verifier = randomBytes(32).toString('base64url');
  const { url } = await authorize({ agent, cookie, verifier });
  expect(url.pathname).toBe('/connect-agent');
  const answer = await post(
    'oauth2/consent',
    { accept: true, oauth_query: requestIn(url) },
    cookie,
  );
  // A failed answer has no body, and so no code.
  const finished: { url: string } = answer.ok
    ? await answer.json()
    : { url: callback };

  return {
    grant_type: 'authorization_code',
    client_id: agent,
    redirect_uri: callback,
    code: new URL(finished.url).searchParams.get('code') ?? '',
    code_verifier: verifier,
  };
}

/** Goes through the whole sign-in as an agent and a person who allows it. */
async function connect(cookie: string, agent = claudeCode) {
  const response = await token(await allow(cookie, agent));
  expect(response.status).toBe(200);

  return (await response.json()) as Tokens;
}

function callTool(headers: Record<string, string>, name = 'list_projects') {
  return backend.handleAgent(
    deliver('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: {} },
      }),
    }),
  );
}

function bearer({ access_token }: Tokens) {
  return { authorization: `Bearer ${access_token}` };
}

async function listedProjects(tokens: Tokens) {
  const response = await callTool(bearer(tokens));
  expect(response.status).toBe(200);
  const text = await response.text();
  const message = JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text);

  return (JSON.parse(message.result.content[0].text) as { name: string }[]).map(
    ({ name }) => name,
  );
}

async function project(ownerId: string, name: string) {
  const workspace = await createManagement(db, ownerId).saveWorkspace({
    name: 'Workspace',
  });

  return createProjects(db, ownerId).createProject(workspace.id, {
    name,
    description: '',
    start: 'web-app-with-backend',
  });
}

function events(userId: string) {
  return db
    .select({ agentId: agentEvents.agentId, event: agentEvents.event })
    .from(agentEvents)
    .where(eq(agentEvents.actorId, userId))
    .orderBy(asc(sql`rowid`));
}

function operationsOf(cookie: string) {
  return backend.operations({
    executionId: crypto.randomUUID(),
    headers: new Headers({ cookie }),
  });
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

afterAll(() => runtime.dispose());

it('tells an agent where to sign in', async () => {
  const refused = await callTool({});
  expect(refused.status).toBe(401);
  const metadataUrl = `${origin}/.well-known/oauth-protected-resource/mcp`;
  expect(refused.headers.get('www-authenticate')).toContain(metadataUrl);

  const resource = await backend.handleAuth(deliver(metadataUrl));
  expect(await resource.json()).toMatchObject({
    resource: `${origin}/mcp`,
    authorization_servers: [`${origin}/api/auth`],
    scopes_supported: ['projects:read'],
  });

  const server = await backend.handleAuth(
    deliver('/.well-known/oauth-authorization-server/api/auth'),
  );
  const metadata = await server.json();
  expect(metadata).toMatchObject({
    issuer: `${origin}/api/auth`,
    grant_types_supported: ['authorization_code', 'refresh_token'],
    client_id_metadata_document_supported: true,
  });
  expect(metadata).not.toHaveProperty('registration_endpoint');
});

it('connects an approved agent after the person signs in and allows it', async () => {
  const person = await signUp();
  await project(person.id, 'Mine');

  for (const agent of [claudeCode, codex]) {
    const verifier = randomBytes(32).toString('base64url');
    const signIn = await authorize({ agent, verifier });
    expect(signIn.url.pathname).toBe('/login');

    const signedIn = await post('sign-in/email', {
      email: person.email,
      password,
      oauth_query: requestIn(signIn.url),
    });
    const { url }: { url: string } = await signedIn.json();
    const consent = new URL(url, origin);
    expect(consent.pathname).toBe('/connect-agent');

    const answer = await post(
      'oauth2/consent',
      { accept: true, oauth_query: requestIn(consent) },
      cookieOf(signedIn),
    );
    const finished = new URL(((await answer.json()) as { url: string }).url);
    expect(finished.origin + finished.pathname).toBe(callback);
    expect(finished.searchParams.get('state')).toBe('agent-state');

    const exchange = {
      grant_type: 'authorization_code',
      client_id: agent,
      redirect_uri: callback,
      code: finished.searchParams.get('code') ?? '',
      code_verifier: verifier,
    };
    const granted = await token(exchange);
    expect(granted.headers.get('cache-control')).toContain('no-store');
    expect(await listedProjects((await granted.json()) as Tokens)).toEqual([
      'Mine',
    ]);
    // A code works once.
    expect((await token(exchange)).status).toBe(400);
  }

  expect(await events(person.id)).toEqual([
    { agentId: claudeCode, event: 'connected' },
    { agentId: codex, event: 'connected' },
  ]);
  expect(await operationsOf(person.cookie).agents.list()).toMatchObject({
    connected: [
      { id: claudeCode, name: 'Claude Code' },
      { id: codex, name: 'Codex' },
    ],
    prompt: expect.stringContaining(
      `codex mcp add texivora --url ${origin}/mcp`,
    ),
    setups: [
      {
        name: 'Claude Code',
        command: expect.stringContaining(`${origin}/mcp`),
      },
      { name: 'Codex', command: expect.stringContaining(`${origin}/mcp`) },
    ],
  });
});

it('refuses agents that are not approved, and ways around it', async () => {
  const { cookie } = await signUp();

  for (const agent of [
    'https://vscode.dev/oauth/client-metadata.json',
    'https://claude.ai/oauth/another-client',
    'https://claude.ai.example.com/oauth/claude-code-client-metadata',
    `${claudeCode}?version=2`,
    'https://claude.ai:443/oauth/claude-code-client-metadata',
    'some-agent',
  ]) {
    const { url } = await authorize({ agent, cookie });
    expect(url.pathname, agent).not.toBe('/connect-agent');
    expect(url.searchParams.get('code'), agent).toBeNull();
  }

  for (const changes of [
    { redirect_uri: 'https://attacker.example.test/callback' },
    { redirect_uri: 'http://localhost:6001/elsewhere' },
    { resource: 'https://other.example.test/mcp' },
    { scope: 'projects:write' },
  ]) {
    const { url } = await authorize({ cookie, ...changes });
    expect(url.pathname).not.toBe('/connect-agent');
    expect(url.hostname).not.toBe('attacker.example.test');
  }

  const registration = {
    client_name: 'Own agent',
    redirect_uris: ['http://localhost/callback'],
    token_endpoint_auth_method: 'none',
  };

  for (const path of [
    'oauth2/register',
    'oauth2/create-client',
    'admin/oauth2/create-client',
    'admin/oauth2/resources',
    'oauth2/update-client',
    'oauth2/update-consent',
    'oauth2/continue',
  ]) {
    expect((await post(path, registration, cookie)).status, path).toBe(404);
  }

  // This one only reads forms.
  const introspected = await backend.handleAuth(
    deliver('/api/auth/oauth2/introspect', {
      method: 'POST',
      body: new URLSearchParams({ token: 'any', client_id: claudeCode }),
    }),
  );
  expect(introspected.status).toBe(404);

  const session = await backend.handleAuth(
    deliver('/api/auth/token', { headers: { cookie } }),
  );
  expect(session.status).toBe(404);

  const clients = await db
    .select({ id: oauthClient.clientId })
    .from(oauthClient);
  expect(clients.every(({ id }) => id === claudeCode || id === codex)).toBe(
    true,
  );
});

it('asks each time, and gives nothing when the person refuses', async () => {
  const person = await signUp();
  await connect(person.cookie);

  for (const prompt of ['none', 'login', 'consent']) {
    const { url } = await authorize({ cookie: person.cookie, prompt });
    expect(url.pathname, prompt).toBe('/connect-agent');
  }

  const { url } = await authorize({ cookie: person.cookie });
  expect(url.pathname).toBe('/connect-agent');

  const refused = await post(
    'oauth2/consent',
    { accept: false, oauth_query: requestIn(url) },
    person.cookie,
  );
  const sentTo = new URL(((await refused.json()) as { url: string }).url);
  expect(sentTo.searchParams.get('error')).toBe('access_denied');
  expect(sentTo.searchParams.get('code')).toBeNull();

  // The answer needs what Studio signed, unchanged, and a session.
  const changed = new URLSearchParams(requestIn(url));
  changed.set('client_id', codex);
  const forged = await post(
    'oauth2/consent',
    { accept: true, oauth_query: changed.toString() },
    person.cookie,
  );
  expect(forged.status).toBe(400);
  expect(await events(person.id)).toHaveLength(1);
});

it('only lists projects the person can design in, checked on each call', async () => {
  const owner = await signUp();
  const guest = await signUp();
  const shared = await project(owner.id, 'Shared');
  const seen = await project(owner.id, 'Only seen');
  await project(owner.id, 'Private');
  await db.insert(applicationGrants).values([
    { applicationId: shared.id, userId: guest.id, role: 'designer' },
    { applicationId: seen.id, userId: guest.id, role: 'viewer' },
  ]);
  const tokens = await connect(guest.cookie);
  expect(await listedProjects(tokens)).toEqual(['Shared']);

  await db
    .delete(applicationGrants)
    .where(
      and(
        eq(applicationGrants.applicationId, shared.id),
        eq(applicationGrants.userId, guest.id),
      ),
    );
  expect(await listedProjects(tokens)).toEqual([]);
});

it('takes only agents’ own requests', async () => {
  const person = await signUp();
  const tokens = await connect(person.cookie);

  expect((await callTool({ cookie: person.cookie })).status).toBe(401);
  expect(
    (await callTool({ authorization: 'Bearer eyJhbGciOiJub25lIn0.e30.' }))
      .status,
  ).toBe(401);
  expect(
    (
      await callTool({
        ...bearer(tokens),
        origin: 'https://attacker.example.test',
      })
    ).status,
  ).toBe(403);
  expect((await backend.handleAgent(deliver('/mcp'))).status).toBe(405);

  // An agent's token is no Studio session.
  await expect(
    backend
      .operations({
        executionId: crypto.randomUUID(),
        headers: new Headers(bearer(tokens)),
      })
      .projects.list(),
  ).rejects.toThrow('Sign in to continue.');
});

it('ends an agent’s access at once when it is disconnected', async () => {
  const person = await signUp();
  const other = await signUp();
  const tokens = await connect(person.cookie);
  const codexTokens = await connect(person.cookie, codex);
  const othersTokens = await connect(other.cookie);

  // Leaving Studio is not disconnecting.
  await post('sign-out', {}, person.cookie);
  expect(await listedProjects(tokens)).toEqual([]);
  const renewed = (await (await refresh(claudeCode, tokens)).json()) as Tokens;
  expect(await listedProjects(renewed)).toEqual([]);

  const signedIn = await post('sign-in/email', {
    email: person.email,
    password,
  });
  const cookie = cookieOf(signedIn);
  await operationsOf(cookie).agents.disconnect({ id: claudeCode });

  const refused = await callTool(bearer(renewed));
  expect(refused.status).toBe(401);
  expect(refused.headers.get('www-authenticate')).toContain('invalid_token');
  expect((await refresh(claudeCode, renewed)).status).toBe(400);
  expect(await operationsOf(cookie).agents.list()).toMatchObject({
    connected: [{ id: codex }],
  });
  expect(await listedProjects(codexTokens)).toEqual([]);
  expect(await listedProjects(othersTokens)).toEqual([]);

  const again = await connect(cookie);
  expect(await listedProjects(again)).toEqual([]);
  expect((await callTool(bearer(renewed))).status).toBe(401);

  expect(await events(person.id)).toEqual([
    { agentId: claudeCode, event: 'connected' },
    { agentId: codex, event: 'connected' },
    { agentId: claudeCode, event: 'disconnected' },
    { agentId: claudeCode, event: 'connected' },
  ]);
});

it('keeps what a disconnected agent had from working once it is connected again', async () => {
  const { cookie } = await signUp();
  const { agents } = operationsOf(cookie);
  const tokens = await connect(cookie);
  const pending = await allow(cookie);
  await agents.disconnect({ id: claudeCode });

  // Connected again at once, as from another installation.
  const again = await connect(cookie);
  expect((await token(pending)).status).toBe(400);
  expect((await callTool(bearer(tokens))).status).toBe(401);
  expect((await refresh(claudeCode, tokens)).status).toBe(400);
  expect(await listedProjects(again)).toEqual([]);

  // A second installation shares the connection, and leaves the first be.
  const second = await connect(cookie);
  expect(await listedProjects(again)).toEqual([]);
  await agents.disconnect({ id: claudeCode });
  expect((await callTool(bearer(again))).status).toBe(401);
  expect((await callTool(bearer(second))).status).toBe(401);
});

it('takes an answer only from the account that was asked', async () => {
  const asked = await signUp();
  const other = await signUp();
  const { url } = await authorize({ cookie: asked.cookie });
  const answer = await post(
    'oauth2/consent',
    { accept: true, oauth_query: requestIn(url) },
    other.cookie,
  );
  expect(answer.status).toBe(400);
  expect((await operationsOf(other.cookie).agents.list()).connected).toEqual(
    [],
  );
});

it('has no connection that was not recorded, and keeps an earlier one', async () => {
  const person = await signUp();
  const { agents } = operationsOf(person.cookie);
  const tokens = await connect(person.cookie);

  await binding.exec(
    "CREATE TRIGGER fail_events BEFORE INSERT ON agent_events BEGIN SELECT RAISE(ABORT, 'test'); END;",
  );

  try {
    // The answer has no code when the record fails.
    expect((await allow(person.cookie)).code).toBe('');
    expect((await allow(person.cookie, codex)).code).toBe('');
  } finally {
    await binding.exec('DROP TRIGGER fail_events;');
  }

  expect(await listedProjects(tokens)).toEqual([]);
  expect(await agents.list()).toMatchObject({
    connected: [{ id: claudeCode }],
  });
  await connect(person.cookie, codex);
  expect((await agents.list()).connected).toHaveLength(2);
  expect(await events(person.id)).toEqual([
    { agentId: claudeCode, event: 'connected' },
    { agentId: codex, event: 'connected' },
  ]);

  // Only a password reset is about every agent.
  await expect(agents.disconnect({ id: '' })).rejects.toThrow(
    'Invalid request input.',
  );
  expect((await agents.list()).connected).toHaveLength(2);
});

it('logs a tool’s operation under the agent’s own request', async () => {
  const { cookie } = await signUp();
  const tokens = await connect(cookie);
  const lines: string[] = [];
  const spies = (['log', 'info'] as const).map((level) =>
    vi
      .spyOn(console, level)
      .mockImplementation((line) => void lines.push(JSON.stringify(line))),
  );
  const response = await callTool(bearer(tokens));
  await response.text();
  spies.forEach((spy) => {
    spy.mockRestore();
  });

  const id = response.headers.get('x-execution-id');
  expect(id).toBeTruthy();
  expect(
    lines.some((line) => line.includes('projects.list') && line.includes(id!)),
  ).toBe(true);
});

it('disconnects every agent when the password is reset', async () => {
  const person = await signUp();
  const tokens = await connect(person.cookie);
  await post('request-password-reset', { email: person.email });
  await Promise.all(background.splice(0));
  const link = /https:\/\/\S+/.exec(send.mock.lastCall?.[0]?.text)?.[0] ?? '';
  const reset = await post('reset-password', {
    newPassword: 'the-second-long-password',
    token: new URLSearchParams(new URL(link).hash.slice(1)).get('token'),
  });
  expect(reset.status).toBe(200);

  expect((await callTool(bearer(tokens))).status).toBe(401);
  expect((await refresh(claudeCode, tokens)).status).toBe(400);
  expect(
    await db
      .select()
      .from(oauthRefreshToken)
      .where(eq(oauthRefreshToken.userId, person.id)),
  ).toEqual([]);
  expect(await events(person.id)).toEqual([
    { agentId: claudeCode, event: 'connected' },
    { agentId: claudeCode, event: 'disconnected' },
  ]);
});

it('describes only approved agents to the person who is asked', async () => {
  const person = await signUp();
  const { agents } = operationsOf(person.cookie);

  expect(
    await agents.describe({
      id: codex,
      scope: 'offline_access projects:read unknown',
    }),
  ).toEqual({
    id: codex,
    name: 'Codex',
    host: 'chatgpt.com',
    permissions: ['projects:read'],
    userEmail: person.email,
  });
  await expect(
    agents.describe({ id: 'some-agent', scope: 'projects:read' }),
  ).rejects.toThrow('You do not have access to this resource.');
});
