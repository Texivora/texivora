import { createHash, randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  agentEvents,
  applicationGrants,
  auditEvents,
  closedDraftChanges,
  closedDrafts,
  draftChanges,
  drafts,
  oauthClient,
  oauthRefreshToken,
  partTargets,
  projectAssets,
  projectPages,
  projectParts,
  projectReleases,
  user,
  workspacePlugins,
} from '@texivora/database/schema';
import {
  createPageDocument,
  type ProjectTheme,
  starterTheme,
} from '@texivora/kernel';
import { parseQuery } from '@texivora/queries';
import { and, asc, eq, sql } from 'drizzle-orm';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, expect, it, vi } from 'vite-plus/test';
import {
  clearDrafts,
  copyOpenPack,
  createPrivateBackend,
} from '../src/private';
import { screenshotHeight } from '../src/screenshots/photograph';
import type { PackWorkflow } from '../src/services/open-packs';
import {
  createAssets,
  createCollections,
  createManagement,
  createPluginServers,
  createProjects,
} from './helpers';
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
const images = (await runtime.getR2Bucket(
  'WORKSPACE_IMAGES',
)) as unknown as R2Bucket;
const send = vi.fn();
/** Cloudflare's hosted browser, through the library that opens it. */
const { launch, limits } = vi.hoisted(() => ({
  launch: vi.fn<() => Promise<ReturnType<typeof fakeBrowser>>>(),
  limits: vi.fn(async () => ({ timeUntilNextAllowedBrowserAcquisition: 5 })),
}));
vi.mock('@cloudflare/puppeteer', () => ({ default: { launch, limits } }));
const background: Promise<unknown>[] = [];
/** Runs a copy as Cloudflare does: later, and keeping only plain data. */
const iconPacks: PackWorkflow = {
  create: async (options) => {
    background.push(
      copyOpenPack(environment, options!.params!, async (_name, work) =>
        JSON.parse(JSON.stringify((await work()) ?? null)),
      ).catch(() => undefined),
    );

    return {} as WorkflowInstance;
  },
};
/** The Worker that makes PDFs. */
const latex = {
  makePdf: async ({ source }: { source: string }) => ({
    pdf: new TextEncoder().encode(`PDF of ${source}`).buffer,
  }),
};
const environment = {
  DB: binding,
  WORKSPACE_IMAGES: images,
  BROWSER: { fetch: vi.fn() },
  ICON_PACKS: iconPacks,
  LATEX: latex,
  BETTER_AUTH_SECRET: crypto.randomUUID(),
  BETTER_AUTH_URL: origin,
  AUTH_IP_SOURCE: 'cloudflare',
  SIGNUP_MODE: 'open',
  EMAIL_DELIVERY: 'cloudflare',
  EMAIL_FROM: 'invitations@example.test',
  EMAIL: { send },
} as Parameters<typeof createPrivateBackend>[0];
const backend = createPrivateBackend(environment, {
  waitUntil: (promise) => background.push(promise),
});
const claude = 'https://claude.ai/oauth/mcp-oauth-client-metadata';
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

/** Where an agent waits for the person's answer. */
function callbackOf(agent: string) {
  return agent === claude
    ? 'https://claude.ai/api/mcp/auth_callback'
    : callback;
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
    redirect_uri: callbackOf(agent),
    scope: 'projects:read drafts:write offline_access',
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
async function allow(
  cookie: string,
  agent = claudeCode,
  changes: { scope?: string } = {},
) {
  const verifier = randomBytes(32).toString('base64url');
  const { url } = await authorize({ agent, cookie, verifier, ...changes });
  expect(url.pathname).toBe('/connect-agent');
  const answer = await post(
    'oauth2/consent',
    { accept: true, oauth_query: requestIn(url) },
    cookie,
  );
  // A failed answer has no body, and so no code.
  const finished: { url: string } = answer.ok
    ? await answer.json()
    : { url: callbackOf(agent) };

  return {
    grant_type: 'authorization_code',
    client_id: agent,
    redirect_uri: callbackOf(agent),
    code: new URL(finished.url).searchParams.get('code') ?? '',
    code_verifier: verifier,
  };
}

/** Goes through the whole sign-in as an agent and a person who allows it. */
async function connect(
  cookie: string,
  agent = claudeCode,
  changes: { scope?: string } = {},
) {
  const response = await token(await allow(cookie, agent, changes));
  expect(response.status).toBe(200);

  return (await response.json()) as Tokens;
}

/** An agent's message to the MCP server. */
function message(
  headers: Record<string, string>,
  method: string,
  params: object,
) {
  return backend.handleAgent(
    deliver('/mcp', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  );
}

function callTool(
  headers: Record<string, string>,
  name = 'list_projects',
  input: object = {},
) {
  return message(headers, 'tools/call', { name, arguments: input });
}

async function readMessage(response: Response) {
  expect(response.status).toBe(200);
  const text = await response.text();

  return JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text);
}

/** What a tool answers, with any longer text, or what went wrong. */
async function useTool(tokens: Tokens, name: string, input: object = {}) {
  const { result, error } = await readMessage(
    await callTool(bearer(tokens), name, input),
  );

  if (error || result.isError) {
    return { error: String(error?.message ?? result.content[0].text) };
  }

  const [value, text] = result.content as { text: string }[];

  return { value: JSON.parse(value!.text), text: text?.text };
}

function bearer({ access_token }: Tokens) {
  return { authorization: `Bearer ${access_token}` };
}

/** A browser whose pages are `height` high and all have these problems. */
function fakeBrowser(height = 900, problems: object[] = []) {
  let screen = { width: 0, height: 0, mobile: false };
  const session = {
    send: vi.fn(async (method: string, options: object) => {
      if (method === 'Emulation.setDeviceMetricsOverride') {
        screen = options as typeof screen;

        return {};
      }

      return { data: btoa(`picture of ${screen.width}`) };
    }),
  };
  const page = {
    setOfflineMode: vi.fn(),
    setContent: vi.fn(async (_html: string) => undefined),
    createCDPSession: async () => session,
    evaluate: vi.fn(async (expression: string) =>
      expression.startsWith('screenshots.prepare(')
        ? {
            width: screen.width,
            fullWidth: screen.width,
            height,
            from: 0,
            to: Math.min(height, screenshotHeight),
            problems,
          }
        : undefined,
    ),
  };

  return {
    page,
    pages: async () => [page],
    close: vi.fn(async () => undefined),
  };
}

/** The browser the next screenshots are taken with. */
function nextBrowser(...page: Parameters<typeof fakeBrowser>) {
  const browser = fakeBrowser(...page);
  launch.mockResolvedValueOnce(browser);

  return browser;
}

async function listedProjects(tokens: Tokens) {
  const { value } = await useTool(tokens, 'list_projects');

  return (value as { name: string }[]).map(({ name }) => name);
}

/** A theme with another primary color, as an agent would propose it. */
function withPrimary(light: string, theme = starterTheme()): ProjectTheme {
  return {
    ...theme,
    colors: theme.colors.map((item) =>
      item.role === 'primary' ? { ...item, light } : item,
    ),
  };
}

/** The ID in the address that an agent passes on to its person. */
function proposalIn(answer: { value?: { reviewAt: string } }) {
  return new URL(answer.value!.reviewAt).searchParams.get('proposal')!;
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

/** What is kept of what was accepted or discarded in a project. */
async function closedChanges(projectId: string) {
  const rows = await db
    .select({
      kind: closedDraftChanges.kind,
      resourceId: closedDraftChanges.resourceId,
      name: closedDraftChanges.name,
      document: closedDraftChanges.document,
      before: closedDraftChanges.before,
    })
    .from(closedDraftChanges)
    .innerJoin(closedDrafts, eq(closedDrafts.id, closedDraftChanges.closedId))
    .where(eq(closedDrafts.applicationId, projectId))
    .orderBy(asc(sql`${closedDraftChanges}.rowid`));

  return rows.map(({ document, before, ...row }) => ({
    ...row,
    document: document && JSON.parse(document),
    before: before && JSON.parse(before),
  }));
}

it('tells an agent where to sign in', async () => {
  const refused = await callTool({});
  expect(refused.status).toBe(401);
  const metadataUrl = `${origin}/.well-known/oauth-protected-resource/mcp`;
  expect(refused.headers.get('www-authenticate')).toContain(metadataUrl);
  // Agents ask for the permissions named here.
  expect(refused.headers.get('www-authenticate')).toContain(
    'scope="projects:read drafts:write"',
  );

  const resource = await backend.handleAuth(deliver(metadataUrl));
  expect(await resource.json()).toMatchObject({
    resource: `${origin}/mcp`,
    authorization_servers: [`${origin}/api/auth`],
    scopes_supported: ['projects:read', 'drafts:write'],
  });

  const server = await backend.handleAuth(
    deliver('/.well-known/oauth-authorization-server/api/auth'),
  );
  const metadata = await server.json();
  expect(metadata).toMatchObject({
    issuer: `${origin}/api/auth`,
    grant_types_supported: ['authorization_code', 'refresh_token'],
    client_id_metadata_document_supported: true,
    token_endpoint_auth_methods_supported: ['none'],
  });
  expect(metadata).not.toHaveProperty('registration_endpoint');
});

it('connects an approved agent after the person signs in and allows it', async () => {
  const person = await signUp();
  await project(person.id, 'Mine');

  for (const agent of [claude, claudeCode, codex]) {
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
    expect(finished.origin + finished.pathname).toBe(callbackOf(agent));
    expect(finished.searchParams.get('state')).toBe('agent-state');

    const exchange = {
      grant_type: 'authorization_code',
      client_id: agent,
      redirect_uri: callbackOf(agent),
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
    { agentId: claude, event: 'connected' },
    { agentId: claudeCode, event: 'connected' },
    { agentId: codex, event: 'connected' },
  ]);
  expect(await operationsOf(person.cookie).agents.list()).toMatchObject({
    connected: [
      { id: claude, name: 'Claude' },
      { id: claudeCode, name: 'Claude Code' },
      { id: codex, name: 'Codex' },
    ],
    prompt: expect.stringContaining(
      `codex mcp add texivora --url ${origin}/mcp`,
    ),
    setups: [
      { name: 'Claude', copy: `${origin}/mcp` },
      { name: 'Claude Code', copy: expect.stringContaining(`${origin}/mcp`) },
      { name: 'Codex', copy: expect.stringContaining(`${origin}/mcp`) },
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
    expect(url.href, agent).toBe(`${origin}/unknown-agent`);
  }

  for (const changes of [
    { redirect_uri: 'https://attacker.example.test/callback' },
    { redirect_uri: 'http://localhost:6001/elsewhere' },
    { redirect_uri: callbackOf(claude) },
    { agent: claude, redirect_uri: callback },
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
  const approved = [claude, claudeCode, codex];
  expect(clients.every(({ id }) => approved.includes(id))).toBe(true);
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

it('describes a project, and gives one part of it in full', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Site');
  const tokens = await connect(person.cookie);
  const operations = operationsOf(person.cookie);
  const [{ parts } = { parts: [] }] = await operations.projects.list();
  const app = parts.find(({ kind }) => kind === 'web')!;
  const backendPart = parts.find(({ kind }) => kind === 'backend')!;
  const titleField = crypto.randomUUID();
  const bodyField = crypto.randomUUID();
  const content = { projectId, partId: backendPart.id };
  const posts = await operations.collections.create({
    ...content,
    name: 'Posts',
    fields: [
      { id: titleField, name: 'Title', type: 'text', required: true },
      { id: bodyField, name: 'Body', type: 'long-text' },
    ],
  });
  const body = 'word '.repeat(50).trim();
  const hello = await operations.items.create({
    ...content,
    collectionId: posts.id,
    values: { [titleField]: 'Hello', [bodyField]: body },
  });
  const cardId = crypto.randomUUID();
  const design = createPageDocument();
  await operations.components.save({
    projectId,
    expectedRevision: 0,
    components: {
      version: 1,
      components: [
        {
          id: cardId,
          name: 'Card',
          scope: { apps: [app.id] },
          design,
          props: [{ id: 'title', name: 'Title', kind: 'text', default: 'Hi' }],
        },
      ],
    },
  });
  const inputs = {
    slug: { type: 'path', name: 'slug', sample: 'hello' },
  } as const;
  await operations.variables.save({
    projectId,
    expectedRevision: 0,
    variables: {
      version: 1,
      variables: [
        {
          id: crypto.randomUUID(),
          name: 'This post',
          source: {
            type: 'query',
            query: parseQuery('SELECT Title FROM posts WHERE slug = :slug', [
              posts,
            ]).query as never,
            inputs,
          },
          scope: { project: true, apps: [], pages: [] },
          loading: 'automatic',
        },
      ],
    },
  });
  const [home] = await operations.pages.list({ projectId, partId: app.id });
  const page = { projectId, partId: app.id, pageId: home!.id };
  const size = { width: { mode: 'fill' }, height: { mode: 'hug' } } as const;
  const element = {
    id: 'card',
    parentId: 'root',
    type: 'component',
    component: cardId,
    props: { title: 'Welcome' },
    ...size,
  } as const;
  const { revision } = await operations.pages.save({
    ...page,
    expectedRevision: home!.revision,
    name: 'Home',
    document: { ...design, nodes: [...design.nodes, element] },
  });

  const outline = await useTool(tokens, 'read_project', { projectId });
  expect(outline.value).toMatchObject({
    name: 'Site',
    apps: [
      {
        id: app.id,
        kind: 'web',
        pages: [{ id: home!.id, name: 'Home', address: '/' }],
      },
    ],
    collections: [
      {
        id: posts.id,
        name: 'Posts',
        address: 'posts',
        fields: ['Title (text, required)', 'Body (long-text)'],
      },
    ],
    components: [
      { id: cardId, name: 'Card', apps: [app.id], props: ['Title (text)'] },
    ],
    variables: [{ name: 'This post', offeredOn: 'every page' }],
  });

  const pageInput = { projectId, appId: app.id, pageId: home!.id };
  const read = await useTool(tokens, 'read_page', pageInput);
  expect(read.value).toMatchObject({
    id: home!.id,
    name: 'Home',
    revision,
    variables: [
      {
        name: 'This post',
        source: expect.stringContaining(':slug'),
        inputs,
      },
    ],
  });
  expect(read.text?.split('\n')).toEqual([
    expect.stringMatching(/^root stack: width 1440/),
    '  card copy of "Card": width fill, height hug, Title = "Welcome"',
  ]);
  const full = await useTool(tokens, 'read_page', {
    ...pageInput,
    elementId: 'card',
  });
  expect(full.value.elements).toEqual([element]);
  expect(
    await useTool(tokens, 'read_page', { ...pageInput, elementId: 'none' }),
  ).toEqual({ error: expect.stringContaining('no element with this ID') });

  const component = await useTool(tokens, 'read_component', {
    projectId,
    componentId: cardId,
  });
  expect(component.value).toMatchObject({ name: 'Card', revision: 1 });
  expect(component.text).toMatch(/^root stack: /);

  const collection = { projectId, collectionId: posts.id };
  const { value: listed } = await useTool(
    tokens,
    'read_collection',
    collection,
  );
  expect(listed).toMatchObject({
    name: 'Posts',
    total: 1,
    items: [
      {
        id: hello.id,
        address: 'hello',
        status: 'not published',
        values: {
          Title: 'Hello',
          Body: expect.stringMatching(/… \(249 characters\)$/),
        },
      },
    ],
  });
  const { value: item } = await useTool(tokens, 'read_collection', {
    ...collection,
    itemId: hello.id,
  });
  expect(item.values).toEqual({ Title: 'Hello', Body: body });

  // Changing only the address of a published item is a change too.
  const itemPlace = { ...content, collectionId: posts.id, itemId: hello.id };
  const published = await operations.items.publish({
    ...itemPlace,
    expectedRevision: hello.revision,
  });
  const readItem = { ...collection, itemId: hello.id };
  expect(
    (await useTool(tokens, 'read_collection', readItem)).value.status,
  ).toBe('published');
  await operations.items.save({
    ...itemPlace,
    expectedRevision: published.revision,
    values: { [titleField]: 'Hello', [bodyField]: body },
    slug: 'hello-again',
  });
  const { value: edited } = await useTool(tokens, 'read_collection', readItem);
  expect(edited).toMatchObject({
    address: 'hello-again',
    status: 'published, edited since',
  });
  expect(edited).not.toHaveProperty('publishedValues');
});

it('reads nothing in projects the person cannot design in', async () => {
  const owner = await signUp();
  const viewer = await signUp();
  const { id: projectId } = await project(owner.id, 'Only seen');
  await db
    .insert(applicationGrants)
    .values({ applicationId: projectId, userId: viewer.id, role: 'viewer' });
  const tokens = await connect(viewer.cookie);
  const refused = { error: expect.stringContaining('no project with this ID') };
  const id = crypto.randomUUID();
  const inputs = {
    read_project: {},
    read_page: { appId: id, pageId: id },
    read_component: { componentId: id },
    read_collection: { collectionId: id },
    take_screenshot: { appId: id, pageId: id },
  };

  for (const [name, input] of Object.entries(inputs)) {
    expect(await useTool(tokens, name, { projectId, ...input })).toEqual(
      refused,
    );
  }
});

it('shows a page as it would be published, with what to look at', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie, codex);
  const operations = operationsOf(person.cookie);
  const [{ parts } = { parts: [] }] = await operations.projects.list();
  const app = parts.find(({ kind }) => kind === 'web')!;
  const [home] = await operations.pages.list({ projectId, partId: app.id });
  const photo = await createAssets(db, person.id, images).uploadAsset(
    projectId,
    {
      name: 'Photo',
      bytes: new TextEncoder().encode('photo bytes'),
      contentType: 'image/png',
      width: 12,
      height: 8,
    },
  );
  const design = createPageDocument();
  const size = { width: { mode: 'fill' }, height: { mode: 'hug' } } as const;
  await operations.pages.save({
    projectId,
    partId: app.id,
    pageId: home!.id,
    expectedRevision: home!.revision,
    name: 'Home',
    document: {
      ...design,
      nodes: [
        ...design.nodes,
        {
          id: 'welcome',
          parentId: 'root',
          type: 'text',
          variant: 'heading',
          text: 'Welcome',
          appearance: { color: { token: 'tok_color_primary' } },
          ...size,
        },
        {
          id: 'photo',
          parentId: 'root',
          type: 'image',
          assetId: photo.id,
          alt: '',
          fit: 'cover',
          ...size,
        },
      ],
    },
  });
  const input = { projectId, appId: app.id, pageId: home!.id };
  const browser = nextBrowser(2400, [
    { kind: 'contrast', element: 1, ratio: 2.5, needed: 3 },
  ]);

  const { result } = await readMessage(
    await callTool(bearer(tokens), 'take_screenshot', input),
  );
  const [about, ...shown] = result.content as Record<string, string>[];
  expect(JSON.parse(about!.text!)).toEqual({ scheme: 'light' });
  // One browser took all of them.
  expect(
    shown.map(({ type, text, data }) =>
      type === 'text' ? JSON.parse(text!) : atob(data!),
    ),
  ).toEqual(
    [
      ['compact', 393],
      ['medium', 834],
      ['expanded', 1280],
    ].flatMap(([size, width]) => [
      {
        size,
        width,
        height: 2400,
        from: 0,
        to: 1600,
        warnings: [
          'Text is hard to read on what is behind it: "Welcome" (welcome) has 2.50:1 and needs 3:1.',
        ],
      },
      `picture of ${width}`,
    ]),
  );
  expect(shown.at(-1)).toMatchObject({ type: 'image', mimeType: 'image/webp' });
  expect(browser.close).toHaveBeenCalledOnce();

  // Everything the page needs is in it, as the browser can load nothing.
  const { setOfflineMode, setContent, evaluate } = browser.page;
  expect(setOfflineMode).toHaveBeenCalledWith(true);
  expect(setOfflineMode.mock.invocationCallOrder[0]).toBeLessThan(
    setContent.mock.invocationCallOrder[0]!,
  );
  const html = setContent.mock.lastCall![0];
  expect(html).toContain('Welcome');
  expect(html).toContain('--tx-color-tok_color_primary:');
  expect(html).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
  expect(evaluate).toHaveBeenCalledWith(
    expect.stringContaining(btoa('photo bytes')),
  );

  // A theme can be tried on it, and nothing is saved.
  const another = nextBrowser();
  const tried = await useTool(tokens, 'take_screenshot', {
    ...input,
    sizes: ['compact', 'compact'],
    theme: withPrimary('#123456'),
  });
  expect(JSON.parse(tried.text!)).toMatchObject({
    size: 'compact',
    warnings: [],
  });
  expect(another.page.setContent.mock.lastCall![0]).toContain('#123456');
  // Each size is shown once.
  expect(
    another.page.evaluate.mock.calls.filter(([expression]) =>
      expression.startsWith('screenshots.prepare('),
    ),
  ).toHaveLength(1);
  expect(await operations.themes.get({ projectId })).toMatchObject({
    revision: 1,
  });

  expect(
    await db
      .select({ actorId: auditEvents.actorId, agentId: auditEvents.agentId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, projectId),
          eq(auditEvents.operation, 'page.photographed'),
        ),
      ),
  ).toEqual([
    { actorId: person.id, agentId: codex },
    { actorId: person.id, agentId: codex },
  ]);
});

it('shows a page made for each item with a published one', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const operations = operationsOf(person.cookie);
  const [{ parts } = { parts: [] }] = await operations.projects.list();
  const app = parts.find(({ kind }) => kind === 'web')!;
  const backendPart = parts.find(({ kind }) => kind === 'backend')!;
  const title = crypto.randomUUID();
  const posts = await operations.collections.create({
    projectId,
    partId: backendPart.id,
    name: 'Posts',
    fields: [{ id: title, name: 'Title', type: 'text', required: true }],
  });
  const collection = {
    projectId,
    partId: backendPart.id,
    collectionId: posts.id,
  };
  const [first, second] = await Promise.all(
    ['First', 'Second'].map((name) =>
      operations.items.create({ ...collection, values: { [title]: name } }),
    ),
  );
  const page = await operations.pages.create({
    projectId,
    partId: app.id,
    name: 'Post',
  });
  await operations.pages.save({
    projectId,
    partId: app.id,
    pageId: page.id,
    expectedRevision: page.revision,
    name: 'Post',
    slug: 'posts',
    document: { ...createPageDocument(), itemsOf: posts.id },
  });
  const input = {
    projectId,
    appId: app.id,
    pageId: page.id,
  };
  const nothing = { error: expect.stringContaining('no published item') };
  expect(await useTool(tokens, 'take_screenshot', input)).toEqual(nothing);

  await operations.items.publish({
    ...collection,
    itemId: second!.id,
    expectedRevision: second!.revision,
  });
  nextBrowser();
  const { value } = await useTool(tokens, 'take_screenshot', input);
  expect(value.item).toBe('second');
  expect(
    await useTool(tokens, 'take_screenshot', { ...input, item: first!.slug }),
  ).toEqual(nothing);
});

it('says why there is no screenshot, and stops at the hourly limit', async () => {
  const person = await signUp();
  const { id: projectId, workspaceId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const operations = operationsOf(person.cookie);
  const [{ parts } = { parts: [] }] = await operations.projects.list();
  const app = parts.find(({ kind }) => kind === 'web')!;
  const [home] = await operations.pages.list({ projectId, partId: app.id });
  const take = () =>
    useTool(tokens, 'take_screenshot', {
      projectId,
      appId: app.id,
      pageId: home!.id,
    });
  const refused = (status: number, message: string) =>
    new Error(
      `Unable to create new browser: code: ${status}: message: ${message}`,
    );

  // The next browser is allowed soon, so the agent does not have to ask again.
  launch.mockRejectedValueOnce(refused(429, 'Rate limit exceeded'));
  nextBrowser();
  expect((await take()).value).toMatchObject({ scheme: 'light' });

  launch
    .mockRejectedValueOnce(refused(429, 'Rate limit exceeded'))
    .mockRejectedValueOnce(refused(429, 'Rate limit exceeded'));
  expect(await take()).toEqual({ error: expect.stringContaining('busy') });

  launch.mockRejectedValueOnce(
    refused(429, 'Browser time limit exceeded for today'),
  );
  expect(await take()).toEqual({
    error: expect.stringContaining('no time left'),
  });

  launch.mockRejectedValueOnce(refused(500, 'Something broke'));
  expect(await take()).toEqual({
    error: expect.stringContaining('could not be taken'),
  });

  // Its time counts until it is closed, so a page that fails closes it too.
  const broken = nextBrowser();
  broken.page.evaluate.mockRejectedValue(new Error('The page is gone'));
  expect(await take()).toEqual({
    error: expect.stringContaining('could not be taken'),
  });
  expect(broken.close).toHaveBeenCalledOnce();

  // Each of those counted, as the browser was asked for all of them.
  await db.run(
    sql`INSERT INTO audit_events (id, actor_id, workspace_id, application_id, operation, execution_id)
      SELECT ${projectId} || value, ${person.id}, ${workspaceId}, ${projectId}, 'page.photographed', 'earlier'
      FROM json_each(${JSON.stringify(Array.from({ length: 54 }, (_, index) => index))})`,
  );
  nextBrowser();
  expect(await take()).not.toHaveProperty('error');
  const calls = launch.mock.calls.length;
  expect(await take()).toEqual({
    error: expect.stringContaining('Too many screenshots'),
  });
  expect(launch).toHaveBeenCalledTimes(calls);
});

it('explains itself to an agent', async () => {
  const { cookie } = await signUp();
  const headers = bearer(await connect(cookie));
  const { result: started } = await readMessage(
    await message(headers, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'agent', version: '1.0.0' },
    }),
  );
  expect(started.instructions).toContain('read_guide');

  const { result: guide } = await readMessage(
    await callTool(headers, 'read_guide'),
  );
  expect(guide.content[0].text).toContain('# How Texivora works');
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

it('reads, checks and proposes a theme, which changes nothing by itself', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie, codex);
  const operations = operationsOf(person.cookie);
  const { value: read } = await useTool(tokens, 'read_theme', { projectId });
  expect(read).toEqual({
    revision: 1,
    theme: starterTheme(),
    fonts: expect.arrayContaining(['sans-serif', 'Georgia']),
  });
  const [style, ...styles] = starterTheme().textStyles;
  const unknown = {
    ...read.theme,
    textStyles: [{ ...style, fontFamily: 'Nowhere, serif' }, ...styles],
  };
  const refused = await useTool(tokens, 'propose_theme', {
    projectId,
    revision: 1,
    theme: unknown,
  });
  expect(refused.error).toContain('does not have all of these fonts');

  const theme = withPrimary('#ffff00', read.theme);
  const check = await useTool(tokens, 'check_theme', { projectId, theme });
  expect(check.value).toEqual({
    changes: true,
    warnings: [expect.stringContaining('On primary on Primary')],
  });

  const proposed = await useTool(tokens, 'propose_theme', {
    projectId,
    revision: 1,
    theme,
  });
  expect(proposed.value).toEqual({
    draftId: expect.any(String),
    reviewAt: expect.stringContaining(`${origin}/projects/${projectId}/theme?`),
    expiresAt: expect.any(String),
    warnings: check.value.warnings,
    whenDone: expect.stringContaining('Only if they asked you'),
  });
  expect(await operations.themes.get({ projectId })).toMatchObject({
    revision: 1,
    theme: starterTheme(),
  });
  expect(
    await operations.drafts.readTheme({ projectId, id: proposalIn(proposed) }),
  ).toEqual({ agent: 'Codex', proposed: theme, saved: starterTheme() });

  // Only the proposal is recorded, with the agent and the person it was for.
  expect(
    await db
      .select({
        actorId: auditEvents.actorId,
        agentId: auditEvents.agentId,
      })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, projectId),
          eq(auditEvents.operation, 'project_theme.proposed'),
        ),
      ),
  ).toEqual([{ actorId: person.id, agentId: codex }]);
});

it('remembers whose theme a person accepted, also when they change it', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const id = proposalIn(
    await useTool(tokens, 'propose_theme', {
      projectId,
      revision: 1,
      theme: withPrimary('#0f766e'),
    }),
  );
  const colleague = await signUp();
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  const save = (cookie: string, expectedRevision: number, primary: string) =>
    operationsOf(cookie).themes.save({
      projectId,
      expectedRevision,
      theme: withPrimary(primary),
      proposalId: id,
    });
  const { activity, drafts: proposals } = operationsOf(person.cookie);
  const newest = async () => (await activity.list({ projectId })).entries[0];

  await save(person.cookie, 1, '#0e7490');
  expect(await newest()).toMatchObject({
    kind: 'draft',
    draft: 'theme',
    outcome: 'accepted',
    agent: expect.any(String),
    byAgent: false,
  });
  const { changes } = await activity.open({
    projectId,
    key: (await newest())!.key,
  });
  // It shows what was saved, and not what was proposed.
  expect(JSON.stringify(changes)).toContain('#0e7490');
  expect(JSON.stringify(changes)).not.toContain('#0f766e');
  await expect(proposals.readTheme({ projectId, id })).rejects.toThrow(
    'This proposal is no longer there.',
  );

  // Someone else's proposal makes a save nobody's but their own.
  const other = proposalIn(
    await useTool(tokens, 'propose_theme', {
      projectId,
      revision: 2,
      theme: withPrimary('#b45309'),
    }),
  );
  await operationsOf(colleague.cookie).themes.save({
    projectId,
    expectedRevision: 2,
    theme: withPrimary('#b45309'),
    proposalId: other,
  });
  expect(await newest()).toMatchObject({ kind: 'theme', agent: null });
});

it('keeps an outdated proposal from replacing newer work', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const operations = operationsOf(person.cookie);
  const proposal = { projectId, revision: 1, theme: withPrimary('#0f766e') };
  const id = proposalIn(await useTool(tokens, 'propose_theme', proposal));

  expect(await operations.jobs.list()).toMatchObject([
    { kind: 'draft', change: 'theme', id, projectId, working: false },
  ]);
  await operations.themes.save({
    projectId,
    expectedRevision: 1,
    theme: withPrimary('#b91c1c'),
  });
  expect(await operations.jobs.list()).toEqual([]);
  await expect(operations.drafts.readTheme({ projectId, id })).rejects.toThrow(
    'The theme changed after this was proposed.',
  );
  expect((await useTool(tokens, 'propose_theme', proposal)).error).toContain(
    'The theme changed since you read it.',
  );
  expect(
    (
      await useTool(tokens, 'propose_theme', {
        projectId,
        revision: 2,
        theme: withPrimary('#b91c1c'),
      })
    ).error,
  ).toContain('nothing to propose');
  expect(
    (
      await useTool(tokens, 'propose_theme', {
        projectId,
        revision: 2,
        theme: withPrimary('red'),
      })
    ).error,
  ).toContain('Invalid');
});

it('opens a proposal only for its person, while they can design', async () => {
  const owner = await signUp();
  const guest = await signUp();
  const { id: projectId } = await project(owner.id, 'Shared');
  const { id: elsewhere } = await project(guest.id, 'Own');
  const grant = and(
    eq(applicationGrants.applicationId, projectId),
    eq(applicationGrants.userId, guest.id),
  );
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: guest.id,
    role: 'designer',
  });
  const tokens = await connect(guest.cookie);
  const theme = withPrimary('#0f766e');
  const id = proposalIn(
    await useTool(tokens, 'propose_theme', { projectId, revision: 1, theme }),
  );
  const { drafts: own, jobs } = operationsOf(guest.cookie);
  expect(await own.readTheme({ projectId, id })).toMatchObject({
    agent: 'Claude Code',
  });

  const gone = 'This proposal is no longer there.';
  await expect(
    operationsOf(owner.cookie).drafts.readTheme({ projectId, id }),
  ).rejects.toThrow(gone);
  await expect(
    operationsOf(owner.cookie).drafts.discardTheme({ projectId, id }),
  ).rejects.toThrow(gone);
  await expect(own.readTheme({ projectId: elsewhere, id })).rejects.toThrow(
    gone,
  );
  expect(await operationsOf(owner.cookie).jobs.list()).toEqual([]);
  expect(await jobs.list()).toMatchObject([{ id, agent: 'Claude Code' }]);

  // A person proposes nothing. They change the theme itself.
  await expect(
    own.proposeTheme({ projectId, revision: 1, theme }),
  ).rejects.toThrow('You do not have access');

  // The role counts on each call, for the agent and for the person.
  await db.update(applicationGrants).set({ role: 'viewer' }).where(grant);
  const refused = 'You do not have access to this resource.';
  await expect(own.readTheme({ projectId, id })).rejects.toThrow(refused);
  await expect(own.discardTheme({ projectId, id })).rejects.toThrow(refused);
  expect(await jobs.list()).toEqual([]);
  expect(await useTool(tokens, 'check_theme', { projectId, theme })).toEqual({
    error: refused,
  });
  expect(
    await useTool(tokens, 'propose_theme', { projectId, revision: 1, theme }),
  ).toEqual({ error: refused });

  await db.delete(applicationGrants).where(grant);
  expect(await useTool(tokens, 'read_theme', { projectId })).toEqual({
    error: refused,
  });
});

it('builds an app in a draft, which the project only gets once it is accepted', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { value: started } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Studio site',
  });
  const { draftId, homePageId } = started;
  expect(started.reviewAt).toBe(
    `${origin}/projects/${projectId}/drafts/${draftId}`,
  );
  const draft = { projectId, draftId };
  const { value: about } = await useTool(tokens, 'create_page', {
    ...draft,
    name: 'About us',
    settings: { seo: { title: 'About our studio' } },
  });

  const home = { ...draft, pageId: homePageId };
  const link = {
    id: 'more',
    parentId: 'root',
    type: 'text',
    text: 'About us',
    action: { type: 'navigate', pageId: about.pageId },
  };
  expect(
    (
      await useTool(tokens, 'edit_page', {
        ...home,
        edits: [{ do: 'add', elements: [link] }],
      })
    ).value,
  ).toMatchObject({ revision: 2, elements: 2 });
  expect(
    await useTool(tokens, 'edit_page', {
      ...home,
      edits: [{ do: 'remove', id: 'less' }],
    }),
  ).toEqual({ error: expect.stringContaining('less') });

  // The tools for looking at pages take one in a draft too.
  const read = await useTool(tokens, 'read_page', home);
  expect(read.value).toMatchObject({ name: 'Home', revision: 2 });
  expect(read.text).toContain('About us');
  nextBrowser();
  const shown = await useTool(tokens, 'take_screenshot', {
    ...home,
  });
  expect(shown.error).toBeUndefined();
  expect(
    await useTool(tokens, 'read_page', { projectId, pageId: homePageId }),
  ).toEqual({ error: expect.stringContaining('draftId') });

  const { value: before } = await useTool(tokens, 'read_project', {
    projectId,
  });
  expect(before.drafts).toMatchObject([{ id: draftId, name: 'Studio site' }]);
  expect(before.apps).not.toContainEqual(
    expect.objectContaining({ name: 'Studio site' }),
  );

  const { appDrafts } = operationsOf(person.cookie);
  const { version } = await appDrafts.preview(draft);
  await appDrafts.accept({ ...draft, version });
  const { value: after } = await useTool(tokens, 'read_project', {
    projectId,
  });
  expect(after.drafts).toEqual([]);
  expect(after.apps).toContainEqual(
    expect.objectContaining({
      name: 'Studio site',
      pages: [
        expect.objectContaining({ id: homePageId, address: '/' }),
        expect.objectContaining({ id: about.pageId, name: 'About us' }),
      ],
    }),
  );
});

it('gives the site of an accepted app the redirects of its draft', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { value: started } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Moved',
  });
  const draft = { projectId, draftId: started.draftId };
  const edit = (input: object) =>
    useTool(tokens, 'edit_redirects', { ...draft, ...input });

  await edit({
    redirects: [
      { from: '/Blog/*', to: '/posts/*' },
      { from: '/old', to: '/a' },
    ],
  });
  const wrong = await edit({ redirects: [{ from: '/', to: '/a' }] });
  expect(wrong.error).toContain('/ to /a: The home page');
  const circle = await edit({ redirects: [{ from: '/a', to: '/old' }] });
  expect(circle.error).toContain('circles');
  const redirects = [
    { from: '/blog/*', to: '/posts/*' },
    { from: '/new', to: 'https://example.com/' },
  ];
  await edit({ redirects: redirects.slice(1), remove: ['/old/'] });
  expect((await edit({})).value).toEqual({ redirects });

  const operations = operationsOf(person.cookie);
  const { version, ...preview } = await operations.appDrafts.preview(draft);
  expect(preview.redirects).toBe(2);
  const app = await operations.appDrafts.accept({ ...draft, version });
  expect(
    await operations.redirects.list({ projectId, partId: app.id }),
  ).toEqual(redirects.map(({ from, to }) => ({ source: from, target: to })));
});

it('gives an app in a draft content of its own', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { value: started } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Blog',
  });
  const draft = { projectId, draftId: started.draftId };
  const use = async (tool: string, input: object) =>
    (await useTool(tokens, tool, { ...draft, ...input })).value;
  const { collectionId } = await use('create_collection', {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text', required: true },
      { name: 'Body', type: 'long-text' },
    ],
  });
  const { items } = await use('create_items', {
    collectionId,
    items: [{ values: { Title: 'Hello', Body: 'First words' } }],
  });
  expect(items).toMatchObject([{ address: 'hello' }]);
  const { itemId } = items[0];
  await use('edit_item', { itemId, values: { Body: 'Better words' } });
  expect(await use('read_collection', { collectionId, itemId })).toMatchObject({
    values: { Title: 'Hello', Body: 'Better words' },
  });

  const { variableId, columns } = await use('create_variable', {
    name: 'Post',
    source: {
      type: 'query',
      sql: 'SELECT title, body FROM posts WHERE slug = :slug LIMIT 1',
      inputs: { slug: { type: 'path', name: 'slug', sample: 'hello' } },
    },
  });
  const { pageId } = await use('create_page', {
    name: 'Post',
    itemsOf: collectionId,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'body',
            parentId: 'root',
            type: 'text',
            text: 'Body',
            links: { text: [{ variable: variableId, column: columns[1].key }] },
          },
        ],
      },
    ],
  });
  const read = await useTool(tokens, 'read_page', { ...draft, pageId });
  expect(read.value).toMatchObject({
    itemsOf: { id: collectionId, name: 'Posts' },
    variables: [{ id: variableId, columns }],
  });
  expect(read.text).toContain('{Post.Body}');
  nextBrowser();
  const shown = await useTool(tokens, 'take_screenshot', { ...draft, pageId });
  expect(shown.value).toMatchObject({ item: 'hello' });
});

/**
 * An agent of a designer, or of the owner, and the app they work on: Home and
 * these pages.
 */
async function draftOfChanges(names: string[], role = 'designer') {
  const owner = await signUp();
  const designer = await signUp();
  const { id: projectId } = await project(owner.id, 'Shared');
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: designer.id,
    role: 'designer',
  });
  const { cookie } = role === 'owner' ? owner : designer;
  const tokens = await connect(cookie);
  const { appDrafts, pages } = operationsOf(cookie);
  const app = { projectId, partId: projectId };
  const ids = (await pages.list(app)).map(({ id }) => id);

  for (const name of names) {
    ids.push((await pages.create({ ...app, name })).id);
  }

  // An app lists its pages in the order they were made, down to the second.
  for (const [index, id] of ids.entries()) {
    await db
      .update(projectPages)
      .set({ createdAt: new Date(index * 1000) })
      .where(eq(projectPages.id, id));
  }

  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const draft = { projectId, draftId: value.draftId as string };

  return {
    owner,
    tokens,
    draft,
    ids,
    appDrafts,
    pages,
    read: (pageId: string) => pages.get({ ...app, pageId }),
    use: (tool: string, input: object = {}) =>
      useTool(tokens, tool, { ...draft, ...input }),
    components: operationsOf(cookie).components,
    variables: operationsOf(cookie).variables,
    items: operationsOf(cookie).items,
    collections: operationsOf(cookie).collections,
    accept: async (ids: string[]) => {
      const { version } = await appDrafts.reviewEdits(draft);

      return appDrafts.acceptEdits({ ...draft, version, ids });
    },
  };
}

it('changes pages of an app in a draft, and saves those the person accepts', async () => {
  const { owner, tokens, draft, ids, read, use, accept, ...person } =
    await draftOfChanges(['About']);
  const [home, about] = ids as [string, string];
  const { projectId } = draft;
  const { value: team } = await use('create_page', { name: 'Team' });
  const link = {
    id: 'more',
    parentId: 'root',
    type: 'text',
    text: 'Team',
    action: { type: 'navigate', pageId: team.pageId },
  };
  await use('edit_page', {
    pageId: home,
    edits: [{ do: 'add', elements: [link] }],
  });
  await use('edit_page', {
    pageId: about,
    settings: { seo: { title: 'About us' } },
  });
  expect((await use('read_page', { pageId: home })).text).toContain('Team');
  expect(await read(home)).toMatchObject({ revision: 1 });

  // Only a designer's own project role is needed, and nobody else sees it.
  await expect(
    operationsOf(owner.cookie).appDrafts.reviewEdits(draft),
  ).rejects.toThrow('no longer there');
  expect(
    await useTool(tokens, 'create_app', { projectId, name: 'New' }),
  ).toEqual({ error: 'You do not have access to this resource.' });

  const review = await person.appDrafts.reviewEdits(draft);
  expect(review.pages).toMatchObject([
    { name: 'Home', elements: { added: [{ id: 'more' }] } },
    {
      name: 'About',
      settings: [{ label: 'Search title', before: '', after: 'About us' }],
      before: { changedSince: false },
    },
    { name: 'Team', before: undefined },
  ]);
  await expect(accept([home])).rejects.toThrow('Accept Team too');

  // Nor can one change be swapped for another under the same approval.
  await use('undo_change', { id: about });
  await use('edit_page', {
    pageId: about,
    settings: { seo: { title: 'Something else' } },
  });
  await expect(
    person.appDrafts.acceptEdits({
      ...draft,
      version: review.version,
      ids: [about],
    }),
  ).rejects.toThrow('changed while you looked at it');
  await use('edit_page', {
    pageId: about,
    settings: { seo: { title: 'About us' } },
  });

  // What the person saves meanwhile is never replaced before they see it.
  const saved = await read(about);
  await person.pages.save({
    projectId,
    partId: projectId,
    pageId: about,
    expectedRevision: 1,
    name: 'About me',
    document: saved.document,
  });
  await expect(
    person.appDrafts.acceptEdits({
      ...draft,
      version: review.version,
      ids: [about],
    }),
  ).rejects.toThrow('changed while you looked at it');

  const { value: menu } = await use('create_collection', {
    name: 'Menu',
    fields: [
      { name: 'Name', type: 'text' },
      { name: 'Page', type: 'link' },
    ],
  });
  await use('create_items', {
    collectionId: menu.collectionId,
    items: [
      {
        values: {
          Name: 'Team',
          Page: { type: 'navigate', pageId: team.pageId },
        },
      },
    ],
  });
  await expect(accept([about])).rejects.toThrow('Accept Team too');
  expect(await accept([home, team.pageId])).toMatchObject({ left: 1 });
  expect(await read(home)).toMatchObject({ revision: 2 });
  expect(await read(team.pageId)).toMatchObject({ name: 'Team', revision: 1 });
  expect(await read(about)).toMatchObject({ name: 'About me', revision: 2 });

  const { pages: left } = await person.appDrafts.reviewEdits(draft);
  expect(left).toMatchObject([{ id: about, before: { changedSince: true } }]);
  expect(await accept([about])).toMatchObject({ left: 0 });
  expect(await read(about)).toMatchObject({
    document: { settings: { seo: { title: 'About us' } } },
    revision: 3,
  });
  expect(await person.appDrafts.list({ projectId })).toEqual([]);
});

it('changes components of a project in a draft, and saves those the person accepts', async () => {
  const { owner, draft, ids, pages, components, use, accept, appDrafts } =
    await draftOfChanges(['About']);
  const [home, about] = ids as [string, string];
  const { projectId } = draft;
  const mobile = await operationsOf(owner.cookie).parts.add({
    projectId,
    kind: 'mobile',
  });
  const [header, footer] = [crypto.randomUUID(), crypto.randomUUID()];
  const design = createPageDocument();
  const words = (text: string) => ({
    ...design,
    nodes: [
      ...design.nodes,
      {
        id: 'words',
        parentId: 'root',
        type: 'text' as const,
        variant: 'paragraph' as const,
        width: { mode: 'hug' as const },
        height: { mode: 'hug' as const },
        text,
      },
    ],
  });
  const list = [
    { id: header, name: 'Header', scope: { apps: [projectId] } },
    { id: footer, name: 'Footer', scope: { apps: [projectId, mobile.id] } },
  ].map((item) => ({ ...item, design: words(item.name), props: [] }));
  await components.save({
    projectId,
    expectedRevision: 0,
    components: { version: 1, components: list },
  });
  const app = { projectId, partId: projectId };
  await pages.save({
    ...app,
    pageId: home,
    expectedRevision: 1,
    name: 'Home',
    document: {
      ...design,
      nodes: [
        ...design.nodes,
        {
          id: 'top',
          parentId: 'root',
          type: 'component',
          component: header,
          width: { mode: 'fill' },
          height: { mode: 'hug' },
        },
      ],
    },
  });
  const change = (componentId: string, set: object, input: object = {}) =>
    use('edit_component', {
      componentId,
      edits: [{ do: 'change', id: 'words', set }],
      ...input,
    });
  const link = { action: { type: 'navigate', pageId: about } };
  const names = async () =>
    (await components.get({ projectId })).components.components.map(
      ({ name, design: { nodes } }) => [name, nodes.at(-1)],
    );

  await change(header, { text: 'New header', ...link });
  await change(footer, { text: 'New footer' }, { name: 'Bottom' });
  // The other app does not have the page.
  expect((await change(footer, link)).error).toContain('other apps too');
  const { value: open } = await use('create_variable', {
    name: 'Open',
    source: { type: 'value', value: true },
  });
  const state = {
    id: 'open',
    kind: 'custom',
    name: 'Open',
    condition: {
      nodes: [{ type: 'column', source: open.variableId, column: 'value' }],
      root: 0,
    },
  };
  expect((await change(footer, { states: [state] })).error).toContain(
    'the variable Open',
  );
  expect((await use('read_component', { componentId: header })).text).toContain(
    'New header',
  );
  expect(await names()).toMatchObject([
    ['Header', { text: 'Header' }],
    ['Footer', { text: 'Footer' }],
  ]);

  const review = await appDrafts.reviewEdits(draft);
  expect(review.components).toMatchObject([
    {
      name: 'Header',
      before: { name: 'Header', changedSince: false },
      elements: { changed: [{ name: 'New header', before: 'Header' }] },
      usedOn: ['Home'],
      elsewhere: false,
    },
    { name: 'Bottom', before: { name: 'Footer' }, usedOn: [], elsewhere: true },
  ]);
  expect(review.added.components).toEqual([]);
  // The review shows each by itself, before and after.
  const before = await appDrafts.previewSaved(draft);
  expect(
    [review.components, before.pages].map(
      (shown) => shown.find(({ id }) => id === header)?.file,
    ),
  ).toEqual([expect.stringContaining(header), expect.stringContaining(header)]);

  // Saving one of them does not hide that the person changed the other.
  expect(await accept([header])).toMatchObject({ left: 1 });
  const { revision } = await components.get({ projectId });
  const [saved] = (await components.get({ projectId })).components.components;
  await components.save({
    projectId,
    expectedRevision: revision,
    components: {
      version: 1,
      components: [saved!, { ...list[1]!, design: words('By hand') }],
    },
  });
  expect((await appDrafts.reviewEdits(draft)).components).toMatchObject([
    { id: footer, before: { changedSince: true } },
  ]);
  expect(await accept([footer])).toMatchObject({ left: 0 });
  expect(await names()).toMatchObject([
    ['Header', { text: 'New header' }],
    ['Bottom', { text: 'New footer' }],
  ]);
  expect(
    (await components.get({ projectId })).components.components[1]!.scope.apps,
  ).toEqual([projectId, mobile.id]);
});

it('changes variables of a project in a draft, and saves those the person accepts', async () => {
  const { draft, tokens, ids, use, accept, variables, appDrafts } =
    await draftOfChanges(['About']);
  const [home, about] = ids as [string, string];
  const { projectId } = draft;
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text' },
      { name: 'Body', type: 'long-text' },
    ],
  });
  await use('create_items', {
    collectionId: posts.collectionId,
    items: [{ values: { Title: 'Hello', Body: 'First words' } }],
  });
  const query = (sql: string) => ({ source: { type: 'query', sql } });
  const { value: created } = await use('create_variable', {
    name: 'Posts',
    ...query('SELECT title, body FROM posts'),
  });
  const { variableId } = created;
  const show = (pageId: string, column: string, input: object = {}) =>
    use('edit_page', {
      pageId,
      edits: [
        {
          do: 'add',
          elements: [
            {
              id: 'shown',
              parentId: 'root',
              type: 'text',
              text: 'Words',
              links: { text: [{ variable: variableId, column }] },
            },
          ],
        },
      ],
      ...input,
    });
  await show(home, created.columns[1].key);
  await accept([home]);
  const saved = await variables.get({ projectId });

  // The project has all of it now, so the next draft changes it.
  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };
  const change = (sql: string, input: object = {}) =>
    use('edit_variable', { variableId, ...query(sql), ...input, ...next });

  const save = async (chosen: string[]) => {
    const { version } = await appDrafts.reviewEdits(next);

    return appDrafts.acceptEdits({ ...next, version, ids: chosen });
  };

  expect((await change('SELECT title FROM posts')).error).toContain(
    'Body on Home',
  );
  const { value: changed } = await change(
    'SELECT title, body, slug AS address FROM posts LIMIT 3',
    { name: 'Latest posts' },
  );
  await show(about, changed.columns[2].key, next);
  expect(await variables.get({ projectId })).toEqual(saved);

  const review = await appDrafts.reviewEdits(next);
  expect(review.variables).toMatchObject([
    {
      name: 'Latest posts',
      file: 'index.html',
      before: { name: 'Posts', changedSince: false },
      columns: { added: [{ name: 'address' }], removed: [] },
      usedOn: ['Home', 'About'],
      elsewhere: false,
    },
  ]);
  expect(review.added.variables).toEqual([]);
  await expect(save([about])).rejects.toThrow('Accept Latest posts too');
  expect(
    (await use('undo_change', { id: variableId, ...next })).error,
  ).toContain('address on About');

  expect(await save([variableId])).toMatchObject({ left: 1 });
  const [before] = saved.variables.variables;
  expect((await variables.get({ projectId })).variables.variables).toEqual([
    { ...before, name: 'Latest posts', source: expect.anything() },
  ]);
  expect(await save([about])).toMatchObject({ left: 0 });
});

it('changes items of a project in a draft, and saves those the person accepts', async () => {
  const { draft, tokens, ids, use, accept, appDrafts, items } =
    await draftOfChanges([]);
  const [home] = ids as [string];
  const { projectId } = draft;
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [{ name: 'Title', type: 'text', required: true }],
  });
  const { collectionId } = posts;
  await use('edit_collection', {
    collectionId,
    addFields: [{ name: 'Next', type: 'reference', collectionId }],
  });
  const add = (titles: string[], input: object = {}) =>
    use('create_items', {
      collectionId,
      items: titles.map((Title) => ({ values: { Title } })),
      ...input,
    });
  await add(['Hello', 'Goodbye']);
  const { value: variable } = await use('create_variable', {
    name: 'Posts',
    source: { type: 'query', sql: 'SELECT title FROM posts' },
  });
  await use('edit_page', {
    pageId: home,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'list',
            parentId: 'root',
            type: 'rectangle',
            list: { variable: variable.variableId },
          },
          {
            id: 'title',
            parentId: 'list',
            type: 'text',
            text: 'Title',
            links: {
              text: [
                {
                  variable: variable.variableId,
                  column: variable.columns[0].key,
                },
              ],
            },
          },
        ],
      },
    ],
  });
  await accept([home]);

  // The project has all of it now, so the next draft changes it.
  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };
  const [backendPart] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const place = {
    projectId,
    partId: backendPart!.id,
    collectionId,
  };
  const read = async () =>
    (await items.list(place)).items.map(({ slug, published }) => ({
      slug,
      title: published && Object.values(published)[0],
    }));

  const save = async (chosen: string[]) => {
    const { version } = await appDrafts.reviewEdits(next);

    return appDrafts.acceptEdits({ ...next, version, ids: chosen });
  };

  const listed = (await items.list(place)).items;
  const [hello, goodbye] = [listed[0]!, listed[1]!];

  const change = (itemId: string, input: object) =>
    use('edit_item', { itemId, ...input, ...next });

  expect((await change(hello.id, { address: 'goodbye' })).error).toContain(
    'already has the address',
  );
  const { value: made } = await add(['Later'], next);
  const [{ itemId: later }] = made.items;
  await change(hello.id, { values: { Title: 'Hi', Next: later } });
  const { value: copy } = await use('read_collection', {
    collectionId,
    itemId: hello.id,
    environment: 'development',
    ...next,
  });
  expect(copy.values).toEqual({ Title: 'Hello' });

  await use('remove_item', { itemId: goodbye.id, ...next });
  const removed = await appDrafts.reviewEdits(next);
  expect(
    removed.files.find(({ path }) => path === 'index.html')!.body,
  ).not.toContain('Goodbye');
  await items.unpublish({ ...place, itemId: goodbye.id });
  await expect(
    appDrafts.acceptEdits({
      ...next,
      version: removed.version,
      ids: [goodbye.id],
    }),
  ).rejects.toThrow('changed');
  await items.publish({
    ...place,
    itemId: goodbye.id,
    expectedRevision: goodbye.revision,
  });
  await use('undo_change', { id: goodbye.id, ...next });
  await change(goodbye.id, { published: false, values: {} });
  expect(await read()).toEqual([
    { slug: 'hello', title: 'Hello' },
    { slug: 'goodbye', title: 'Goodbye' },
  ]);

  const review = await appDrafts.reviewEdits(next);
  expect(review.items).toMatchObject([
    { id: later, name: 'Later', before: undefined, usedOn: ['Home'] },
    {
      name: 'Hi',
      collection: 'Posts',
      file: 'index.html',
      before: { published: true, changedSince: false },
      fields: [
        { name: 'Title', before: 'Hello', after: 'Hi' },
        { name: 'Next', before: '', after: 'later' },
      ],
    },
    { name: 'Goodbye', published: false, file: undefined, fields: [] },
  ]);
  const after = review.files.find(({ path }) => path === 'index.html')!;
  const before = (await appDrafts.previewSaved(next)).files.find(
    ({ path }) => path === 'index.html',
  )!;
  expect(before.body).toContain('Goodbye');
  expect(after.body).toContain('Hi');
  expect(after.body).not.toContain('Goodbye');

  await expect(save([hello.id])).rejects.toThrow('Accept Later too');
  await items.save({
    ...place,
    itemId: hello.id,
    expectedRevision: hello.revision,
    values: hello.draft!,
  });
  await expect(
    appDrafts.acceptEdits({
      ...next,
      version: review.version,
      ids: [hello.id, later],
    }),
  ).rejects.toThrow();

  // Taking it off the site by hand is seen first too, and has no revision.
  const { version } = await appDrafts.reviewEdits(next);
  await items.unpublish({ ...place, itemId: hello.id });
  await expect(
    appDrafts.acceptEdits({ ...next, version, ids: [hello.id, later] }),
  ).rejects.toThrow('changed');

  expect(await save([hello.id, later])).toMatchObject({ left: 1 });
  expect(await read()).toEqual([
    { slug: 'hello', title: 'Hi' },
    { slug: 'goodbye', title: 'Goodbye' },
    { slug: 'later', title: 'Later' },
  ]);

  // Hiding an item keeps what someone writes in it meanwhile.
  const [titleField] = Object.keys(goodbye.draft!) as [string];
  await items.save({
    ...place,
    itemId: goodbye.id,
    expectedRevision: goodbye.revision,
    values: { [titleField]: 'Farewell' },
  });
  expect((await appDrafts.reviewEdits(next)).items).toMatchObject([
    { name: 'Farewell', fields: [] },
  ]);
  expect(await save([goodbye.id])).toMatchObject({ left: 0 });
  expect((await read())[1]).toEqual({ slug: 'goodbye', title: null });
  expect((await items.list(place)).items[1]!.draft).toEqual({
    [titleField]: 'Farewell',
  });
  expect(
    (await closedChanges(projectId)).filter(({ kind }) => kind === 'item'),
  ).toMatchObject([
    // Those that came with the collection were new.
    { before: null },
    { before: null },
    { name: 'later', before: null },
    { name: 'hello', before: { slug: 'hello', published: false } },
    { before: { published: true, values: { [titleField]: 'Farewell' } } },
  ]);
});

it('changes the fields of a collection in a draft, and saves them once the person accepts', async () => {
  const { draft, tokens, ids, use, accept, appDrafts, items, collections } =
    await draftOfChanges([]);
  const [home] = ids as [string];
  const { projectId } = draft;
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text', required: true },
      { name: 'Price', type: 'text' },
      { name: 'Note', type: 'text' },
    ],
  });
  const { collectionId } = posts;
  await use('create_items', {
    collectionId,
    items: [
      { values: { Title: 'Hello', Price: '12', Note: 'One' } },
      { values: { Title: 'Goodbye', Price: 'free', Note: 'Two' } },
    ],
  });
  const { value: variable } = await use('create_variable', {
    name: 'Prices',
    source: {
      type: 'query',
      sql: 'SELECT price FROM posts ORDER BY price DESC',
    },
  });
  await use('edit_page', {
    pageId: home,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'price',
            parentId: 'root',
            type: 'text',
            text: 'Price',
            links: {
              text: [
                {
                  variable: variable.variableId,
                  column: variable.columns[0].key,
                },
              ],
            },
          },
        ],
      },
    ],
  });
  await accept([home]);

  // The project has all of it now, so the next draft changes it.
  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };
  const [backendPart] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const place = { projectId, partId: backendPart!.id };

  const read = async () => {
    const [collection] = await collections.list(place);
    const { items: listed } = await items.list({ ...place, collectionId });

    return listed.map(({ published }) =>
      Object.fromEntries(
        collection!.fields.map(({ id, name }) => [name, published?.[id]]),
      ),
    );
  };

  const save = async (chosen: string[]) => {
    const { version } = await appDrafts.reviewEdits(next);

    return appDrafts.acceptEdits({ ...next, version, ids: chosen });
  };

  const edit = (input: object) =>
    use('edit_collection', { collectionId, ...input, ...next });
  const [hello, goodbye] = (
    await items.list({ ...place, collectionId })
  ).items.map(({ id }) => id) as [string, string];
  const saved = await read();

  expect((await edit({ removeFields: ['Price'] })).error).toContain('Prices');
  const { value: changed } = await edit({
    changeFields: [
      { field: 'Title', name: 'Headline' },
      { field: 'price', type: 'number' },
    ],
    removeFields: ['Note'],
    addFields: [{ name: 'Subtitle', type: 'text' }],
    fieldOrder: ['Headline', 'Subtitle'],
  });
  expect(changed.fields).toMatchObject([
    { name: 'Headline', required: true },
    { name: 'Subtitle' },
    { name: 'Price', type: 'number' },
  ]);
  expect(changed.warnings).toEqual([expect.stringContaining('"free"')]);

  // What the changes empty is empty in the preview, and an item saved since
  // can have more of it.
  const early = await appDrafts.reviewEdits(next);
  const shown = early.files.find(({ path }) => path === 'index.html')!.body;
  expect(shown).toContain('>12<');
  expect(shown).not.toContain('>free<');
  const { items: stored } = await items.list({ ...place, collectionId });
  await items.save({
    ...place,
    collectionId,
    itemId: hello,
    expectedRevision: stored[0]!.revision,
    values: stored[0]!.draft!,
  });
  await expect(
    appDrafts.acceptEdits({
      ...next,
      version: early.version,
      ids: [collectionId],
    }),
  ).rejects.toThrow('changed');

  // What a deleted item loses only counts while its deletion is left out.
  await use('remove_item', { itemId: goodbye, ...next });
  expect((await appDrafts.reviewEdits(next)).collections).toMatchObject([
    {
      emptied: [
        {
          lost: 1,
          examples: [],
          deleted: [{ id: goodbye, examples: ['free'] }],
        },
      ],
    },
  ]);
  await use('undo_change', { id: goodbye, ...next });

  await use('edit_item', {
    itemId: hello,
    values: { Subtitle: 'New', Price: 13 },
    ...next,
  });
  await use('edit_item', {
    itemId: goodbye,
    values: { Headline: 'Bye' },
    ...next,
  });
  expect(await read()).toEqual(saved);

  const review = await appDrafts.reviewEdits(next);
  expect(review.collections).toMatchObject([
    {
      id: collectionId,
      file: 'index.html',
      before: { name: 'Posts', changedSince: false },
      fields: [
        { before: { name: 'Title' }, after: { name: 'Headline' } },
        { before: undefined, after: { name: 'Subtitle' } },
        { before: { type: 'text' }, after: { type: 'number' } },
        { before: { name: 'Note' }, after: undefined },
      ],
      order: undefined,
      emptied: [{ name: 'Price', lost: 1, filledBy: [], examples: ['free'] }],
      missing: [],
      usedOn: ['Home'],
    },
  ]);
  expect(review.added.collections).toEqual([]);
  expect(
    review.files.find(({ path }) => path === 'index.html')!.body,
  ).toContain('13');

  // An item needs the collection's changes only for what is new in them.
  await expect(save([hello])).rejects.toThrow('Accept the change to Posts too');
  expect(
    (await use('undo_change', { id: collectionId, ...next })).error,
  ).toContain('Hello fills in Subtitle');
  expect(await save([goodbye])).toMatchObject({ left: 2 });
  expect(await read()).toEqual([
    saved[0],
    { Title: 'Bye', Price: 'free', Note: 'Two' },
  ]);

  expect(await save([collectionId])).toMatchObject({
    left: 1,
    collectionIds: [collectionId],
  });
  expect(await read()).toEqual([
    { Headline: 'Hello', Subtitle: undefined, Price: 12 },
    { Headline: 'Bye', Subtitle: undefined, Price: undefined },
  ]);
  expect((await collections.list(place))[0]!.retiredFields).toMatchObject([
    { field: { name: 'Note' }, erasedAt: null },
  ]);
  expect(await save([hello])).toMatchObject({ left: 0 });
  expect((await read())[0]).toEqual({
    Headline: 'Hello',
    Subtitle: 'New',
    Price: 13,
  });
});

it('takes back the changes to a collection, and keeps its items as they were', async () => {
  const { draft, tokens, ids, use, accept, appDrafts } = await draftOfChanges(
    [],
  );
  const { projectId } = draft;
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text' },
      { name: 'Price', type: 'text' },
      { name: 'Note', type: 'text' },
    ],
  });
  const { collectionId } = posts;
  const { value: made } = await use('create_items', {
    collectionId,
    items: [{ values: { Title: 'Hello', Price: 'free', Note: 'One' } }],
  });
  const [{ itemId }] = made.items;
  await use('edit_page', { pageId: ids[0], name: 'Start' });
  await accept([ids[0]!]);
  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };

  await use('edit_item', { itemId, values: { Title: 'Hi' }, ...next });
  await use('edit_collection', {
    collectionId,
    changeFields: [{ field: 'Price', type: 'number' }],
    removeFields: ['Note'],
    ...next,
  });
  const shown = await use('read_collection', { collectionId, itemId, ...next });
  expect(shown.value.values).toEqual({ Title: 'Hi' });
  await use('edit_item', { itemId, values: { Price: 5 }, ...next });
  expect((await appDrafts.reviewEdits(next)).collections).toMatchObject([
    { emptied: [{ name: 'Price', lost: 1, filledBy: [itemId] }] },
  ]);

  const { error } = await use('undo_change', { id: collectionId, ...next });
  expect(error).toBeUndefined();
  const review = await appDrafts.reviewEdits(next);
  expect(review.collections).toEqual([]);
  expect(review.items).toMatchObject([
    {
      fields: [
        { name: 'Title', before: 'Hello', after: 'Hi' },
        { name: 'Price', before: 'free', after: '5' },
      ],
    },
  ]);
});

it('deletes things of a project once the person accepts it, and nothing still uses them', async () => {
  const { draft, tokens, ids, use, accept, appDrafts, ...project } =
    await draftOfChanges(['About']);
  const [home, about] = ids as [string, string];
  const { projectId } = draft;
  const app = { projectId, partId: projectId };
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [{ name: 'Title', type: 'text' }],
  });
  const { collectionId } = posts;
  const { value: made } = await use('create_items', {
    collectionId,
    items: [{ values: { Title: 'Hello' } }, { values: { Title: 'Bye' } }],
  });
  const { value: variable } = await use('create_variable', {
    name: 'Latest',
    source: { type: 'query', sql: 'SELECT title FROM posts LIMIT 1' },
  });
  const { variableId, columns } = variable;
  const { value: badge } = await use('create_component', { name: 'Badge' });
  const { componentId } = badge;
  const elements = [
    { id: 'badge', type: 'component', component: componentId },
    {
      id: 'more',
      type: 'text',
      text: 'About',
      action: { type: 'navigate', pageId: about },
    },
    {
      id: 'latest',
      type: 'text',
      text: 'Post',
      links: { text: [{ variable: variableId, column: columns[0].key }] },
    },
  ].map((element) => ({ ...element, parentId: 'root' }));
  await use('edit_page', { pageId: home, edits: [{ do: 'add', elements }] });
  await accept([home]);

  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };

  const save = async (chosen: string[]) => {
    const { version } = await appDrafts.reviewEdits(next);

    return appDrafts.acceptEdits({ ...next, version, ids: chosen });
  };

  const removals = [
    ['remove_page', { pageId: about }, 'Home'],
    ['remove_component', { componentId }, 'Home'],
    ['remove_variable', { variableId }, 'Home'],
    ['remove_collection', { collectionId }, 'Latest (variable)'],
  ] as const;

  for (const [tool, input, user] of removals) {
    expect((await use(tool, { ...input, ...next })).error).toContain(
      `Change them first: ${user}.`,
    );
  }

  await use('edit_page', {
    pageId: home,
    edits: elements.map(({ id }) => ({ do: 'remove', id })),
    ...next,
  });
  await use('remove_item', { itemId: made.items[0].itemId, ...next });

  for (const [tool, input] of removals) {
    expect((await use(tool, { ...input, ...next })).error).toBeUndefined();
  }

  // The draft no longer has them, and the project still does.
  expect(
    (
      await use('edit_page', {
        pageId: about,
        settings: { seo: { title: 'Us' } },
        ...next,
      })
    ).error,
  ).toContain('This draft deletes About');
  expect((await use('undo_change', { id: home, ...next })).error).toContain(
    'Home would use About again',
  );
  expect(await project.pages.list(app)).toHaveLength(2);
  const review = await appDrafts.reviewEdits(next);
  expect(review.removed).toMatchObject([
    { kind: 'page', name: 'About', before: { changedSince: false } },
    { kind: 'component', name: 'Badge' },
    { kind: 'variable', name: 'Latest' },
    { kind: 'collection', name: 'Posts', items: 2 },
  ]);

  await expect(save([about])).rejects.toThrow('Accept the change to Home too');
  expect(await save([home, about])).toMatchObject({ left: 3 });
  expect(await project.pages.list(app)).toMatchObject([{ id: home }]);
  await expect(save([collectionId])).rejects.toThrow(
    'Accept the change to Latest too',
  );

  // The person has not seen that an item added since goes too.
  const { version } = await appDrafts.reviewEdits(next);
  const [backendPart] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  await project.items.create({
    projectId,
    partId: backendPart!.id,
    collectionId,
    values: {},
  });
  const rest = [componentId, variableId, collectionId];
  await expect(
    appDrafts.acceptEdits({ ...next, version, ids: rest }),
  ).rejects.toThrow('changed');
  expect(await save(rest)).toMatchObject({ left: 0 });
  expect(
    (await project.components.get({ projectId })).components.components,
  ).toEqual([]);
  expect(
    (await project.variables.get({ projectId })).variables.variables,
  ).toEqual([]);
  const { value: outline } = await useTool(tokens, 'read_project', {
    projectId,
  });
  expect(outline).toMatchObject({ collections: [], drafts: [] });
});

it('deletes an item and an image that nothing shows, and never the last page', async () => {
  const { owner, draft, tokens, ids, use, accept, appDrafts, pages } =
    await draftOfChanges(['About']);
  const [home, about] = ids as [string, string];
  const { projectId } = draft;
  const assetId = crypto.randomUUID();
  const key = `projects/${projectId}/assets/${assetId}`;
  await images.put(key, png);
  await db.insert(projectAssets).values({
    id: assetId,
    applicationId: projectId,
    actorId: owner.id,
    key,
    name: 'team.png',
    contentType: 'image/png',
    size: png.byteLength,
    width: 1,
    height: 1,
  });
  const { value: posts } = await use('create_collection', {
    name: 'Posts',
    fields: [
      { name: 'Title', type: 'text' },
      { name: 'Photo', type: 'image' },
    ],
  });
  const { collectionId } = posts;
  const { value: made } = await use('create_items', {
    collectionId,
    items: [{ values: { Title: 'Hello', Photo: assetId } }],
  });
  const [{ itemId }] = made.items;
  await use('edit_page', { pageId: about, address: 'about' });
  await accept([about]);
  const { value } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: value.draftId as string };
  const remove = (tool: string, input: object) =>
    use(tool, { ...input, ...next });

  expect((await remove('remove_image', { assetId })).error).toContain(
    'Hello in Posts',
  );
  await remove('remove_item', { itemId });
  expect((await remove('remove_image', { assetId })).error).toBeUndefined();
  expect((await remove('undo_change', { id: itemId })).error).toContain(
    'Hello in Posts would use team.png again',
  );

  // Another page can take the address, and then keeps it.
  await remove('remove_page', { pageId: about });
  expect((await remove('read_page', { pageId: about })).error).toContain(
    'This draft deletes About',
  );
  expect((await remove('remove_page', { pageId: home })).error).toContain(
    'needs a page',
  );
  const { value: other } = await use('create_page', {
    name: 'About us',
    address: 'about',
    ...next,
  });
  expect((await use('undo_change', { id: about, ...next })).error).toBeTruthy();

  // It is the only page while the saved ones go.
  await remove('remove_page', { pageId: home });
  expect((await remove('undo_change', { id: other.pageId })).error).toContain(
    'needs a page',
  );
  await remove('undo_change', { id: home });

  const { version } = await appDrafts.reviewEdits(next);
  expect(
    await appDrafts.acceptEdits({
      ...next,
      version,
      ids: [itemId, assetId, about, other.pageId],
    }),
  ).toMatchObject({ left: 0, collectionIds: [collectionId] });
  expect(await images.head(key)).toBeNull();
  expect(await pages.list({ projectId, partId: projectId })).toMatchObject([
    { id: home },
    { id: other.pageId, slug: 'about' },
  ]);
});

/** Makes a release with these page addresses live, until the result is called. */
async function goLive(
  projectId: string,
  actorId: string,
  slugs: (string | null)[],
) {
  const site = and(
    eq(partTargets.partId, projectId),
    eq(partTargets.platform, 'site'),
  );
  const [target] = await db.select().from(partTargets).where(site);
  const release = {
    id: crypto.randomUUID(),
    applicationId: projectId,
    targetId: target!.id,
    number: 1,
    actorId,
    rendererVersion: 1,
    pages: JSON.stringify(slugs.map((slug) => ({ slug }))),
    size: 1,
  };
  await db.insert(projectReleases).values(release);
  await db.update(partTargets).set({ liveReleaseId: release.id }).where(site);

  return () => db.update(partTargets).set({ liveReleaseId: null }).where(site);
}

it('changes the redirects and the name of an app once the person accepts them', async () => {
  const { owner, draft, tokens, ids, use, accept, appDrafts } =
    await draftOfChanges(['About'], 'owner');
  const [, about] = ids as [string, string];
  const { projectId } = draft;
  const app = { projectId, partId: projectId };
  const operations = operationsOf(owner.cookie);
  const saveRedirect = (source: string, target: string) =>
    operations.redirects.save({ ...app, source, target });
  const saved = () => operations.redirects.list(app);
  await saveRedirect('/kept', '/about');
  await saveRedirect('/gone', '/about');
  await saveRedirect('/moved', '/about');

  const redirect = (from: string, to: string) => ({ from, to });
  await use('edit_page', { pageId: about, address: 'about-us' });
  const { value: all } = await use('edit_redirects', {
    redirects: [
      redirect('/about', '/about-us'),
      redirect('/moved', '/about-us'),
    ],
    remove: ['/gone'],
  });
  expect(all.redirects).toEqual([
    redirect('/kept', '/about'),
    redirect('/moved', '/about-us'),
    redirect('/about', '/about-us'),
  ]);
  // Its own name is no change.
  const { name } = await appDrafts.reviewEdits(draft);
  await use('rename_app', { name: 'Bakery' });
  await use('rename_app', { name });
  expect((await appDrafts.reviewEdits(draft)).rename).toBeUndefined();
  await use('rename_app', { name: 'Shop' });
  const { rename: shop } = await appDrafts.reviewEdits(draft);
  await use('undo_change', { id: shop!.id });
  expect((await appDrafts.reviewEdits(draft)).rename).toBeUndefined();
  await use('rename_app', { name: 'Bakery' });

  const review = await appDrafts.reviewEdits(draft);
  const { version, rename, redirects } = review;
  expect(rename).toMatchObject({ before: { name }, after: 'Bakery' });
  expect(redirects?.changes).toEqual([
    { source: '/moved', target: '/about-us', before: '/about' },
    { source: '/about', target: '/about-us', before: undefined },
    { source: '/gone', target: undefined, before: '/about' },
  ]);
  const chosen = [rename!.id, redirects!.id];
  await expect(
    appDrafts.acceptEdits({ ...draft, version, ids: chosen }),
  ).rejects.toThrow('Accept About too');

  // What the person adds meanwhile is seen first, and stays.
  await saveRedirect('/own', '/about');
  await expect(
    appDrafts.acceptEdits({ ...draft, version, ids: [about, ...chosen] }),
  ).rejects.toThrow('changed');

  // Redirects count at once, but the live site has its new page only once
  // someone publishes it.
  const takeOffline = await goLive(projectId, owner.id, [null, 'about']);
  await expect(accept([about, ...chosen])).rejects.toThrow(
    'Visitors to /moved would find nothing',
  );
  await takeOffline();

  expect(await accept([about, ...chosen])).toMatchObject({ left: 0 });
  expect(await saved()).toEqual([
    { source: '/about', target: '/about-us' },
    { source: '/kept', target: '/about' },
    { source: '/moved', target: '/about-us' },
    { source: '/own', target: '/about' },
  ]);
  const { value: outline } = await useTool(tokens, 'read_project', {
    projectId,
  });
  expect(outline.apps).toMatchObject([{ name: 'Bakery' }]);

  // What was there is kept too, as nothing else remembers it.
  const [page, redirected, renamed, ...others] = await closedChanges(projectId);
  expect(others).toEqual([]);
  expect(page).toMatchObject({
    kind: 'page',
    document: { slug: 'about-us' },
    before: { slug: null },
  });
  expect(renamed).toMatchObject({
    kind: 'name',
    document: { name: 'Bakery' },
    before: { name },
  });
  expect(redirected).toMatchObject({ kind: 'redirects' });
  expect(redirected!.before).toContainEqual({
    source: '/gone',
    target: '/about',
  });
});

it('keeps redirects from a page that is not live yet, however they lead there', async () => {
  const { owner, draft, use, accept, appDrafts } = await draftOfChanges(
    [],
    'owner',
  );
  const { projectId } = draft;
  await operationsOf(owner.cookie).redirects.save({
    projectId,
    partId: projectId,
    source: '/old',
    target: '/',
  });
  await goLive(projectId, owner.id, [null]);
  // Publishing makes the address of the page from its name.
  const { value: contact } = await use('create_page', { name: 'Contact' });
  await use('edit_redirects', {
    redirects: [
      { from: '/old', to: '/alias' },
      { from: '/alias', to: '/contact' },
    ],
  });
  const { redirects } = await appDrafts.reviewEdits(draft);

  await expect(accept([redirects!.id])).rejects.toThrow('Accept Contact too');
  await expect(accept([contact.pageId, redirects!.id])).rejects.toThrow(
    'Visitors to /old would find nothing',
  );
  expect(await accept([contact.pageId])).toMatchObject({ left: 1 });
});

it('refuses redirects that only work once a page left out, or not live yet, is there', async () => {
  const { owner, draft, use, accept, appDrafts } = await draftOfChanges(
    [],
    'owner',
  );
  const { projectId } = draft;
  const { redirects: saved } = operationsOf(owner.cookie);

  for (const [source, target] of [
    ['/old', '/'],
    ['/alias', '/contact'],
    ['/back', '/old'],
    ['/shop/start', '/'],
    ['/shop/*', '/contact'],
  ] as const) {
    await saved.save({ projectId, partId: projectId, source, target });
  }

  await goLive(projectId, owner.id, [null]);
  const { value: contact } = await use('create_page', { name: 'Contact' });
  const { value: back } = await use('create_page', {
    name: 'Back',
    address: 'back',
  });
  const lead = (to: string) =>
    use('edit_redirects', { redirects: [{ from: '/old', to }] });
  await lead('/alias');
  const { redirects } = await appDrafts.reviewEdits(draft);
  const id = redirects!.id;

  // The redirect in between was there before.
  await expect(accept([back.pageId, id])).rejects.toThrow('Accept Contact too');

  // Without the first redirect, the second one counts for that address.
  await use('edit_redirects', { remove: ['/shop/start'] });
  await lead('/');
  await expect(accept([back.pageId, id])).rejects.toThrow('Accept Contact too');

  // Only the new page ends this circle.
  await lead('/back');
  await expect(accept([contact.pageId, back.pageId, id])).rejects.toThrow(
    'go around in circles until the site is published',
  );
});

it('refuses to rename an app for a designer', async () => {
  const { use } = await draftOfChanges([]);
  const { error } = await use('rename_app', { name: 'Theirs' });
  expect(error).toContain('Only the owner');
});

it('keeps the addresses of an app apart in a draft of changes', async () => {
  const { draft, ids, pages, read, use, accept } = await draftOfChanges([
    'One',
    'Two',
  ]);
  const [, one, two] = ids as [string, string, string];
  const app = { projectId: draft.projectId, partId: draft.projectId };
  const { id: missing } = await pages.create({
    ...app,
    name: 'Not found',
    role: 'notFound',
  });
  const move = (pageId: string, address: string) =>
    use('edit_page', { pageId, address });

  for (const [pageId, slug] of [
    [one, 'a'],
    [two, 'b'],
  ] as const) {
    const { name, document } = await read(pageId);
    await pages.save({
      ...app,
      pageId,
      name,
      document,
      slug,
      expectedRevision: 1,
    });
  }

  expect((await move(one, 'b')).error).toContain('already uses');
  expect((await move(missing, 'lost')).error).toContain('no address');
  await move(two, 'c');
  await move(one, 'b');
  await move(two, 'a');
  await use('edit_page', {
    pageId: missing,
    settings: { seo: { title: 'Lost?' } },
  });
  await accept([one, two, missing]);
  const listed = await pages.list(app);
  expect(
    Object.fromEntries(listed.map(({ name, slug }) => [name, slug])),
  ).toEqual({ Home: null, One: 'b', Two: 'a', 'Not found': '_not-found' });
});

// A 2×1 PNG: one red pixel and one transparent one.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  'base64',
);

/** Runs `use` while acme.com has an image, and something that is not one. */
async function withWebsite(use: () => Promise<void>) {
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (address) => {
      if (String(address).includes('dns-query')) {
        return Response.json({ Answer: [{ type: 1, data: '93.184.215.14' }] });
      }

      return String(address).endsWith('/team%20photo.png')
        ? new Response(png)
        : new Response('<p>Hi</p>');
    });

  try {
    await use();
  } finally {
    network.mockRestore();
  }
}

/** An agent with a draft, and what it and its person do with its images. */
async function draftWithImages() {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { value: started } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Studio site',
  });
  const draft = { projectId, draftId: started.draftId as string };
  const use = (tool: string, input: object = {}) =>
    useTool(tokens, tool, { ...draft, ...input });

  /** Runs the command an agent got, with this file. */
  async function upload(command: string, body: BodyInit, to = draft.draftId) {
    const pass = /Authorization: (Bearer \S+)"/.exec(command)![1]!;
    const response = await backend.handleDraftImage(
      deliver(`/api/projects/${projectId}/drafts/${to}/images?name=team.png`, {
        method: 'POST',
        headers: { authorization: pass },
        body,
      }),
      projectId,
      to,
    );

    const value = (await response.json()) as { assetId: string };

    return { status: response.status, value };
  }

  async function read(assetId: string, cookie = person.cookie) {
    const response = await backend.handleAssetRead(
      deliver(`/api/projects/${projectId}/assets/${assetId}`, {
        headers: { cookie },
      }),
      projectId,
      assetId,
    );

    return response.status;
  }

  return {
    person,
    projectId,
    tokens,
    draft,
    homePageId: started.homePageId as string,
    appId: started.appId as string,
    use,
    upload,
    read,
    stored: (assetId: string) =>
      images.head(`projects/${projectId}/assets/${assetId}`),
  };
}

it('keeps an agent’s images in the draft until the person accepts it', async () => {
  const { person, projectId, draft, homePageId, use, upload, read, stored } =
    await draftWithImages();
  const { appDrafts, assets } = operationsOf(person.cookie);
  let photo = '';

  await withWebsite(async () => {
    const { value } = await use('download_image', {
      address: 'https://acme.com/team photo.png',
    });
    expect(value).toMatchObject({ name: 'team photo', width: 2, height: 1 });
    photo = value.assetId;
    expect(
      (await use('download_image', { address: 'acme.com/page' })).error,
    ).toContain('PNG');
    expect(
      (await use('download_image', { address: 'http://127.0.0.1/a.png' }))
        .error,
    ).toContain('public');
  });

  const { value: prepared } = await use('prepare_image_upload');
  const uploaded = await upload(prepared.command, png);
  expect(uploaded).toMatchObject({ status: 201, value: { name: 'team' } });
  const logo = uploaded.value.assetId;
  expect((await upload(prepared.command, 'not an image')).status).toBe(422);

  const edited = await use('edit_page', {
    pageId: homePageId,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'photo',
            parentId: 'root',
            type: 'image',
            assetId: photo,
            height: { mode: 'fixed', value: 200 },
          },
        ],
      },
    ],
  });
  expect(edited.error).toBeUndefined();
  expect((await use('remove_image', { assetId: photo })).error).toContain(
    'Home',
  );

  // Only the person the draft is for sees it, and the library has none of it.
  expect((await use('list_images')).value).toHaveLength(2);
  expect(await assets.list({ projectId })).toEqual([]);
  expect(await read(photo)).toBe(200);
  const colleague = await signUp();
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  expect(await read(photo, colleague.cookie)).toBe(404);

  const { version, files } = await appDrafts.preview(draft);
  expect(files.find(({ path }) => path === 'index.html')?.body).toContain(
    `${photo}.png`,
  );
  await appDrafts.accept({ ...draft, version });
  await clearDrafts(environment);
  expect(await assets.list({ projectId })).toMatchObject([
    { id: logo, name: 'team', size: png.byteLength },
    { id: photo, name: 'team photo', width: 2, height: 1 },
  ]);
  expect(await stored(photo)).not.toBeNull();
  expect(await read(photo, colleague.cookie)).toBe(200);
});

it('shows the images of a discarded draft to its person, until it is deleted', async () => {
  const { person, projectId, tokens, use, upload, read, stored } =
    await draftWithImages();
  const { appDrafts, activity } = operationsOf(person.cookie);
  const { value: started } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const draft = { projectId, draftId: started.draftId as string };
  const { value: prepared } = await use('prepare_image_upload', draft);
  const { value } = await upload(prepared.command, png, draft.draftId);
  const photo = value.assetId;
  const edited = await use('edit_page', {
    ...draft,
    pageId: projectId,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'photo',
            parentId: 'root',
            type: 'image',
            assetId: photo,
            height: { mode: 'fixed', value: 200 },
          },
        ],
      },
    ],
  });
  expect(edited.error).toBeUndefined();
  await appDrafts.discard(draft);
  await clearDrafts(environment);

  const [discarded] = (await activity.list({ projectId })).entries;
  const { files } = await activity.draw({
    projectId,
    key: discarded!.key,
    version: 'after',
  });
  expect(files.find(({ path }) => path === 'index.html')?.body).toContain(
    `${photo}.png`,
  );
  expect(await read(photo)).toBe(200);
  const colleague = await signUp();
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  expect(await read(photo, colleague.cookie)).toBe(404);

  await db
    .update(closedDrafts)
    .set({ closedAt: new Date(0) })
    .where(eq(closedDrafts.draftId, draft.draftId));
  await clearDrafts(environment);
  expect(await stored(photo)).toBeNull();
});

it('deletes the images that a draft no longer has, or that expire with it', async () => {
  for (const end of ['removed', 'expired']) {
    const { draft, use, upload, stored } = await draftWithImages();
    const { value: prepared } = await use('prepare_image_upload');
    const { value } = await upload(prepared.command, png);
    await clearDrafts(environment);
    expect(await stored(value.assetId)).not.toBeNull();

    if (end === 'removed') {
      await use('remove_image', { assetId: value.assetId });
    }

    if (end === 'expired') {
      await db
        .update(drafts)
        .set({ expiresAt: new Date(0) })
        .where(eq(drafts.id, draft.draftId));
    }

    await clearDrafts(environment);
    expect(await stored(value.assetId), end).toBeNull();
  }
});

it('takes uploads only for the draft and the connection they were prepared for', async () => {
  const { person, projectId, use, upload } = await draftWithImages();
  const { value: prepared } = await use('prepare_image_upload');
  const tokens = await connect(person.cookie);
  const { value: second } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Another',
  });

  expect((await upload(prepared.command, png, second.draftId)).status).toBe(
    401,
  );
  expect((await upload('-H "Authorization: Bearer forged"', png)).status).toBe(
    401,
  );
  expect((await upload(prepared.command, png)).status).toBe(201);

  await operationsOf(person.cookie).agents.disconnect({ id: claudeCode });
  expect((await upload(prepared.command, png)).status).toBe(401);
});

it('proposes nothing without the permission for it', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie, claudeCode, {
    scope: 'projects:read offline_access',
  });
  const { result } = await readMessage(
    await message(bearer(tokens), 'tools/list', {}),
  );
  expect(result.tools.map(({ name }: { name: string }) => name)).toEqual([
    'list_projects',
    'read_guide',
    'read_project',
    'read_page',
    'take_screenshot',
    'read_component',
    'read_collection',
    'read_theme',
    'check_theme',
  ]);

  const answer = await useTool(tokens, 'propose_theme', {
    projectId,
    revision: 1,
    theme: withPrimary('#0f766e'),
  });
  expect(answer.error).toContain('propose_theme');
  expect(
    await db.select().from(drafts).where(eq(drafts.ownerId, person.id)),
  ).toEqual([]);
});

it('reads the design of a website, and records which agent asked', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  // Many sites name far more colors than their pages use.
  const names = Array.from(
    { length: 50 },
    (_, index) => `--color-${index}: #0000${index + 10};`,
  ).join(' ');
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (address) =>
      String(address).includes('dns-query')
        ? Response.json({ Answer: [{ type: 1, data: '93.184.215.14' }] })
        : new Response(
            `<style>:root { ${names} } body { background: #fffaf0 }</style><p>Hi</p>`,
            { headers: { 'content-type': 'text/html' } },
          ),
    );

  try {
    const read = (address: string) =>
      useTool(tokens, 'read_website', { projectId, address });

    const { value } = await read('acme.com');
    expect(value).toMatchObject({ site: 'acme.com', hasDark: false });
    // What the page is drawn with comes first, without a dark color it lacks.
    expect(value.colors[0]).toEqual({
      name: 'Page background',
      role: 'background',
      light: '#fffaf0',
    });
    expect(value.colors).toHaveLength(20);
    // Only public addresses, as in Studio.
    expect((await read('localhost')).error).toContain('address');
  } finally {
    network.mockRestore();
  }

  expect(
    await db
      .select({ actorId: auditEvents.actorId, agentId: auditEvents.agentId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.applicationId, projectId),
          eq(auditEvents.operation, 'project_theme.website_read'),
        ),
      ),
  ).toEqual([{ actorId: person.id, agentId: claudeCode }]);
});

it('forgets proposals that are old, or too many', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const operations = operationsOf(person.cookie);
  const propose = async () =>
    proposalIn(
      await useTool(tokens, 'propose_theme', {
        projectId,
        revision: 1,
        theme: withPrimary('#0f766e'),
      }),
    );
  const kept = async () =>
    (
      await db
        .select({ id: drafts.id })
        .from(drafts)
        .where(eq(drafts.ownerId, person.id))
    ).map(({ id }) => id);
  const expired = await propose();
  await db
    .update(drafts)
    .set({ expiresAt: new Date(Date.now() - 1) })
    .where(eq(drafts.id, expired));
  await expect(
    operations.drafts.readTheme({ projectId, id: expired }),
  ).rejects.toThrow('This proposal is no longer there.');

  const first = await propose();
  expect(await kept()).toEqual([first]);

  // Nineteen more, so the first has to make room for the last.
  for (let index = 0; index < 19; index += 1) {
    const id = crypto.randomUUID();
    await db.insert(drafts).values({
      id,
      applicationId: projectId,
      ownerId: person.id,
      agentId: claudeCode,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await db.insert(draftChanges).values({
      draftId: id,
      kind: 'theme',
      resourceId: projectId,
      revision: 1,
      document: '{}',
    });
  }

  const last = await propose();
  expect(await kept()).toHaveLength(20);
  expect(await kept()).toContain(last);
  expect(await kept()).not.toContain(first);
});

it('says what to tell an agent, and when its theme is there', async () => {
  const person = await signUp();
  const colleague = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  const { drafts: own } = operationsOf(person.cookie);
  const { drafts: other } = operationsOf(colleague.cookie);
  const ask = await own.askForTheme({ projectId });
  expect(ask.latest).toBeNull();
  expect(ask.address).toBe(`${origin}/mcp`);
  expect(ask.connect).toContain(ask.address);
  expect(ask.setups.map(({ name }) => name)).toEqual([
    'Claude',
    'Claude Code',
    'Codex',
  ]);

  const tokens = await connect(person.cookie);
  const propose = async (color: string) =>
    proposalIn(
      await useTool(tokens, 'propose_theme', {
        projectId,
        revision: 1,
        theme: withPrimary(color),
      }),
    );
  const first = await propose('#0f766e');
  expect(await own.latestTheme({ projectId })).toBe(first);
  expect((await own.askForTheme({ projectId })).latest).toBe(first);

  const second = await propose('#b45309');
  expect(await own.latestTheme({ projectId })).toBe(second);
  // It is for the person whose agent it was, and nobody else.
  expect(await other.latestTheme({ projectId })).toBeNull();

  await db
    .update(drafts)
    .set({ expiresAt: new Date(Date.now() - 1) })
    .where(eq(drafts.ownerId, person.id));
  expect(await own.latestTheme({ projectId })).toBeNull();
  await db
    .update(applicationGrants)
    .set({ role: 'viewer' })
    .where(eq(applicationGrants.userId, colleague.id));
  await expect(other.askForTheme({ projectId })).rejects.toThrow(
    'You do not have access',
  );
  await expect(other.latestTheme({ projectId })).rejects.toThrow(
    'You do not have access',
  );
});

/** Runs `use` while an icon registry answers, with what it has for `path`. */
async function withRegistry(
  answer: (path: string) => unknown,
  use: () => Promise<void>,
) {
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (address) => {
      const url = new URL(String(address));
      const content = answer(`${url.host}${url.pathname}`);

      if (typeof content === 'function') {
        return Response.json(content(url.searchParams));
      }

      return content === undefined
        ? new Response('', { status: 500 })
        : Response.json(content);
    });

  try {
    await use();
  } finally {
    network.mockRestore();
  }
}

// One icon in the middle does more than draw, so no file is where it was.
const shapeNames = Array.from({ length: 450 }, (_, index) => `icon-${index}`);
const shapes: Record<string, unknown> = {
  'api.iconify.design/collections': {
    shapes: {
      name: 'Shapes',
      total: shapeNames.length,
      author: { name: 'Someone' },
      license: { title: 'MIT', spdx: 'MIT' },
      samples: ['icon-1', 'icon-2'],
    },
  },
  'api.iconify.design/collection': {
    uncategorized: shapeNames,
    aliases: { 'other-name': 'icon-449', gone: 'icon-100' },
  },
  'api.iconify.design/shapes.json': (query: URLSearchParams) => ({
    icons: Object.fromEntries(
      query
        .get('icons')!
        .split(',')
        .map((name) => [
          name,
          {
            body:
              name === 'icon-100'
                ? '<script>1</script>'
                : `<path d="M0 ${name.slice(5)}"/>`,
          },
        ]),
    ),
  }),
  'data.jsdelivr.com/v1/packages/npm/@iconify-json/shapes/resolved': {
    version: '1.2.3',
  },
  'cdn.jsdelivr.net/npm/spdx-license-list@6.10.0/licenses/MIT.json': {
    licenseText: 'Permission is granted.',
  },
};

it('adds an open icon pack to a project', async () => {
  const person = await signUp();
  const colleague = await signUp();
  const { id: projectId, workspaceId } = await project(person.id, 'Mine');
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  const tokens = await connect(person.cookie);
  const others = await connect(colleague.cookie);
  const input = { projectId, pluginId: 'iconify:shapes' };
  const { icons } = operationsOf(person.cookie);
  const packs = () =>
    db
      .select()
      .from(workspacePlugins)
      .where(eq(workspacePlugins.workspaceId, workspaceId));

  await withRegistry(
    (path) => shapes[path],
    async () => {
      expect(
        await useTool(tokens, 'find_plugins', { projectId, search: 'shapes' }),
      ).toEqual({
        value: {
          plugins: [
            {
              id: 'iconify:shapes',
              name: 'Shapes',
              description: '450 icons by Someone. License: MIT.',
              installed: false,
            },
          ],
        },
      });
      // A workspace is offered what its owner adds, so nobody else can.
      expect(await useTool(others, 'add_plugin', input)).toEqual({
        error: expect.stringContaining('Only the owner of the workspace'),
      });
      expect(
        (await useTool(others, 'find_plugins', { projectId, search: 'shapes' }))
          .value,
      ).toBe('No plugin fits. Try fewer or other words.');
      expect(await packs()).toEqual([]);

      // Asked for twice at once, it is copied once.
      const [{ value }, again] = await Promise.all([
        useTool(tokens, 'add_plugin', input),
        useTool(tokens, 'add_plugin', input),
      ]);
      expect(again).toEqual({ value });
      expect(value).toEqual({
        pluginId: expect.any(String),
        installed: true,
      });
      const [pack] = await icons.list({ projectId });
      expect(pack).toMatchObject({
        id: value.pluginId,
        names: shapeNames.filter((name) => name !== 'icon-100'),
        aliases: { 'other-name': 'icon-449' },
      });
      // The second file was not full until the last icons came.
      const second = await icons.read({
        projectId,
        pack: pack!.id,
        digest: pack!.digest,
        file: 1,
      });
      expect(Object.keys(second ?? {})).toEqual(shapeNames.slice(201, 401));
      // The last file starts one icon later than it does in the registry.
      expect(
        await icons.read({
          projectId,
          pack: pack!.id,
          digest: pack!.digest,
          file: 2,
        }),
      ).toEqual(
        Object.fromEntries(
          shapeNames.slice(401).map((name) => [
            name,
            {
              body: `<path d="M0 ${name.slice(5)}"/>`,
              width: 16,
              height: 16,
            },
          ]),
        ),
      );
      expect(await packs()).toMatchObject([{ status: 'ready', icons: 449 }]);
      expect(
        await db
          .select({ id: auditEvents.id })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.applicationId, projectId),
              eq(auditEvents.operation, 'workspace_plugin.added'),
              eq(auditEvents.actorId, person.id),
              eq(auditEvents.agentId, claudeCode),
            ),
          ),
      ).toHaveLength(1);

      // The person hears of it once.
      expect(await operationsOf(person.cookie).jobs.list()).toMatchObject([
        { kind: 'saved', change: 'plugin', name: 'Shapes' },
      ]);

      // It is there now, for everybody who designs the project.
      expect(await useTool(others, 'add_plugin', input)).toEqual({ value });
      expect(
        (await useTool(tokens, 'find_plugins', { projectId, search: 'shapes' }))
          .value,
      ).toMatchObject({ plugins: [{ id: value.pluginId, installed: true }] });
    },
  );
});

it('lets a person decide what agents do by themselves, for a workspace and a project too', async () => {
  const person = await signUp();
  const colleague = await signUp();
  const { id: projectId, workspaceId } = await project(person.id, 'Mine');
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: colleague.id,
    role: 'designer',
  });
  const tokens = await connect(person.cookie);
  const { agents } = operationsOf(person.cookie);
  const own = await useTool(tokens, 'find_plugins', {
    projectId,
    search: 'theme toggle',
  });
  const [{ id: pluginId }] = own.value.plugins;
  const add = () => useTool(tokens, 'add_plugin', { projectId, pluginId });
  const refused = { error: expect.stringContaining('only make drafts') };

  expect((await agents.list()).access).toBe('ask');
  await agents.setAccess({ access: 'direct' });
  expect((await agents.list()).access).toBe('direct');

  // The workspace's choice goes before the person's, and the project's first.
  await agents.setWorkspaceAccess({ id: workspaceId, access: 'draft' });
  expect(await add()).toEqual(refused);
  await agents.setProjectAccess({ id: projectId, access: 'ask' });
  expect(
    (await useTool(tokens, 'create_app', { projectId, name: 'Shop' })).value
      .whenDone,
  ).toContain('Only if they asked');
  await agents.setWorkspaceAccess({ id: workspaceId, access: null });
  await agents.setProjectAccess({ id: projectId, access: 'draft' });
  expect(await add()).toEqual(refused);

  // Someone who only designs there has no say in it.
  const others = operationsOf(colleague.cookie).agents;
  await expect(
    others.setProjectAccess({ id: projectId, access: 'direct' }),
  ).rejects.toThrow('You do not have access');
  await expect(
    others.setWorkspaceAccess({ id: workspaceId, access: 'direct' }),
  ).rejects.toThrow('You do not have access');
  expect(await add()).toEqual(refused);

  await agents.setProjectAccess({ id: projectId, access: null });
  expect(await add()).toEqual({ value: { pluginId, installed: true } });

  // What is there already needs no permission.
  await agents.setProjectAccess({ id: projectId, access: 'draft' });
  expect(await add()).toEqual({ value: { pluginId, installed: true } });
});

it('saves its own changes where the person lets it, without what has to wait', async () => {
  const { draft, ids, read, use, collections, items, owner, ...person } =
    await draftOfChanges(['About', 'Old'], 'owner');
  const [home, about, old] = ids as [string, string, string];
  const { projectId } = draft;
  const { agents, themes } = operationsOf(owner.cookie);
  const [backendPart] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const place = { projectId, partId: backendPart!.id };
  const posts = await collections.create({
    ...place,
    name: 'Posts',
    fields: [{ id: crypto.randomUUID(), name: 'Title', type: 'text' }],
  });

  await use('edit_page', {
    pageId: home,
    settings: { seo: { title: 'From the agent' } },
  });
  await use('edit_page', {
    pageId: about,
    settings: { seo: { title: 'About us' } },
  });
  await use('remove_page', { pageId: old });
  // Someone goes on with a page that the agent has changed.
  const page = await read(home);
  await person.pages.save({
    projectId,
    partId: projectId,
    pageId: home,
    expectedRevision: page.revision,
    name: page.name,
    document: {
      ...page.document,
      settings: { seo: { title: 'From a person' } },
    },
  });
  await use('rename_app', { name: 'Name from the agent' });
  await db
    .update(projectParts)
    .set({ name: 'Name from a person' })
    .where(eq(projectParts.id, projectId));
  await use('create_items', {
    collectionId: posts.id,
    items: [{ values: { Title: 'Hello' } }],
  });
  await use('create_collection', {
    name: 'Notes',
    fields: [{ name: 'Title', type: 'text' }],
  });

  // It needs to be asked, unless the person decided otherwise.
  expect(await use('apply_draft')).toEqual({
    error: expect.stringContaining('address in reviewAt'),
  });
  await agents.setProjectAccess({ id: projectId, access: 'draft' });
  const requested = 'Change the title, and save it yourself.';
  expect(await use('apply_draft', { requested })).toEqual({
    error: expect.stringContaining('only make drafts'),
  });
  expect((await read(about)).document.settings?.seo?.title).not.toBe(
    'About us',
  );

  await agents.setProjectAccess({ id: projectId, access: 'ask' });
  // Another agent of the same person has no say in it.
  expect(
    await useTool(await connect(owner.cookie, codex), 'apply_draft', {
      ...draft,
      requested,
    }),
  ).toEqual({ error: expect.stringContaining('no longer there') });
  expect((await use('apply_draft', { requested })).value).toEqual({
    appId: projectId,
    saved: ['About', 'Notes'],
    waiting: [
      {
        id: home,
        name: 'Home',
        why: expect.stringContaining('saved it again'),
      },
      { id: expect.any(String), name: 'Hello', why: expect.any(String) },
      { id: old, name: 'Old', why: 'It deletes something.' },
      {
        id: expect.any(String),
        name: 'Name from the agent',
        why: expect.stringContaining('saved it again'),
      },
    ],
  });
  expect((await read(about)).document.settings?.seo?.title).toBe('About us');
  expect((await read(home)).document.settings?.seo?.title).toBe(
    'From a person',
  );
  expect((await read(old)).name).toBe('Old');
  expect(
    await items.list({
      ...place,
      collectionId: posts.id,
      environment: 'live',
    }),
  ).toMatchObject({ items: [] });
  // The person hears of it, with what the agent says they asked.
  const saves = (await operationsOf(owner.cookie).jobs.list()).filter(
    ({ kind }) => kind === 'saved',
  );
  expect(saves).toMatchObject([
    {
      change: 'edits',
      agent: 'Claude Code',
      resourceId: projectId,
      parts: { names: ['About', 'Notes'], count: 2 },
      requested,
    },
  ]);
  // Nobody else can take it away.
  const stranger = await signUp();
  await operationsOf(stranger.cookie).agents.clearSave({ id: saves[0]!.id });
  expect(await operationsOf(stranger.cookie).jobs.list()).toEqual([]);
  expect(await operationsOf(owner.cookie).jobs.list()).toContainEqual(saves[0]);
  await agents.clearSave({ id: saves[0]!.id });
  expect(await operationsOf(owner.cookie).jobs.list()).not.toContainEqual(
    saves[0],
  );
  // The rest is still there for the person, who can also be the one to call it.
  expect((await person.appDrafts.reviewEdits(draft)).removed).toHaveLength(1);
  await expect(
    operationsOf(owner.cookie).drafts.apply({ ...draft, requested }),
  ).rejects.toThrow('You do not have access');

  await agents.setProjectAccess({ id: projectId, access: 'direct' });
  // What is new is saved also when every change has to wait.
  await use('create_collection', {
    name: 'Events',
    fields: [{ name: 'Title', type: 'text' }],
  });
  expect((await use('apply_draft')).value).toMatchObject({
    saved: ['Events'],
    waiting: { length: 4 },
  });
  const { value: app } = await useTool(person.tokens, 'create_app', {
    projectId,
    name: 'Shop',
  });
  expect(app.whenDone).toContain('call apply_draft');
  expect(
    await useTool(person.tokens, 'apply_draft', {
      projectId,
      draftId: app.draftId,
    }),
  ).toEqual({
    value: { appId: expect.any(String), saved: ['Shop'], waiting: [] },
  });

  const { revision, theme } = await themes.get({ projectId });
  const { value: proposal } = await useTool(person.tokens, 'propose_theme', {
    projectId,
    revision,
    theme: withPrimary('#123456', theme),
  });
  await useTool(person.tokens, 'apply_draft', {
    projectId,
    draftId: proposal.draftId,
  });
  expect(await themes.get({ projectId })).toMatchObject({
    revision: revision + 1,
    theme: withPrimary('#123456', theme),
  });
  // The first one waits as a draft, and the others were saved.
  expect(await operationsOf(owner.cookie).jobs.list()).toMatchObject([
    { kind: 'draft', change: 'edits' },
    { kind: 'saved', change: 'theme', requested: null },
    { kind: 'saved', change: 'app', name: 'Shop' },
    { kind: 'saved', change: 'edits', parts: { names: ['Events'] } },
  ]);

  // The theme is kept as its own revision, unless nothing was made of it.
  const themeOf = async () =>
    (
      await useTool(person.tokens, 'propose_theme', {
        projectId,
        revision: revision + 1,
        theme: withPrimary('#654321', theme),
      })
    ).value.draftId as string;
  await operationsOf(owner.cookie).drafts.discardTheme({
    projectId,
    id: await themeOf(),
  });
  expect(
    await db
      .select({
        kind: closedDrafts.kind,
        name: closedDrafts.name,
        outcome: closedDrafts.outcome,
        byAgent: closedDrafts.byAgent,
      })
      .from(closedDrafts)
      .where(eq(closedDrafts.applicationId, projectId))
      .orderBy(asc(sql`rowid`)),
  ).toMatchObject([
    { kind: 'edits', outcome: 'accepted', byAgent: true },
    { kind: 'edits', outcome: 'accepted', byAgent: true },
    { kind: 'app', name: 'Shop', outcome: 'accepted', byAgent: true },
    { kind: 'theme', name: null, outcome: 'accepted', byAgent: true },
    { kind: 'theme', name: null, outcome: 'discarded', byAgent: false },
  ]);
  const closed = await closedChanges(projectId);
  expect(closed.filter(({ kind }) => kind === 'collection')).toMatchObject([
    { name: 'Notes', before: null },
    { name: 'Events', before: null },
  ]);
  expect(closed.filter(({ kind }) => kind === 'theme')).toMatchObject([
    { document: null },
    { document: withPrimary('#654321', theme) },
  ]);
});

it('keeps nothing of an icon pack that could not be copied', async () => {
  const person = await signUp();
  const { id: projectId, workspaceId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);

  await withRegistry(
    (path) =>
      path === 'cdn.jsdelivr.net/npm/spdx-license-list@6.10.0/licenses/MIT.json'
        ? undefined
        : shapes[path],
    async () =>
      expect(
        await useTool(tokens, 'add_plugin', {
          projectId,
          pluginId: 'iconify:shapes',
        }),
      ).toEqual({ error: expect.stringContaining('could not be copied') }),
  );
  expect(
    await db
      .select()
      .from(workspacePlugins)
      .where(eq(workspacePlugins.workspaceId, workspaceId)),
  ).toEqual([]);
});

it('does what plugins offer in a draft, once the person accepts it', async () => {
  const { owner, tokens, draft, ids, use, accept, appDrafts } =
    await draftOfChanges([]);
  const { projectId } = draft;
  const [home] = ids as [string];
  const { value: plugins } = await useTool(tokens, 'list_plugin_actions', {
    projectId,
  });
  const offered = plugins as { pluginId: string; actions: object[] }[];
  expect(offered.find(({ pluginId }) => pluginId === 'seo')).toMatchObject({
    queries: [{ name: 'site' }],
    actions: [{ name: 'saveSite', input: { type: 'object' } }],
  });
  // Who can do what is up to people, and so is which tools agents have.
  const offeredBy = offered.map(({ pluginId }) => pluginId);
  expect(offeredBy).not.toContain('permissions');
  expect(offeredBy).not.toContain('mcp-server');

  for (const refused of [
    { pluginId: 'permissions', action: 'saveRole', input: {} },
    { pluginId: 'mcp-server', action: 'remove', input: { id: 'any' } },
    { pluginId: 'seo', action: 'site', input: { appId: projectId } },
    { pluginId: 'seo', action: 'saveSite', input: { appId: projectId } },
  ]) {
    expect((await use('use_plugin', refused)).error).toBeDefined();
  }

  // What only the core asks for is not for agents either.
  expect(
    (
      await useTool(tokens, 'ask_plugin', {
        projectId,
        pluginId: 'seo',
        query: 'head',
        input: {},
      })
    ).error,
  ).toContain('nothing with this name');

  // Agents send an empty object where a query takes no input.
  expect(
    await useTool(tokens, 'ask_plugin', {
      projectId,
      pluginId: 'files',
      query: 'list',
      input: {},
    }),
  ).toMatchObject({ value: [] });

  const readSite = async () =>
    (
      await useTool(tokens, 'ask_plugin', {
        projectId,
        pluginId: 'seo',
        query: 'site',
        input: { appId: projectId },
      })
    ).value;
  const site = await readSite();
  const save = (title: string) =>
    use('use_plugin', {
      pluginId: 'seo',
      action: 'saveSite',
      input: { appId: projectId, details: { ...site, title } },
    });
  const { value: first } = await save('Fresh bread');
  const { value: second } = await save('Old bread');
  await use('edit_page', {
    pageId: home,
    settings: { seo: { title: 'Home' } },
  });
  await use('undo_change', { id: second.id });
  expect(await readSite()).toMatchObject({ title: '' });

  const { actions, version } = await appDrafts.reviewEdits(draft);
  expect(actions).toMatchObject([
    {
      id: first.id,
      plugin: 'SEO',
      values: expect.arrayContaining([
        { label: 'Title', value: 'Fresh bread' },
        { label: 'Show in search engines', value: 'Yes' },
      ]),
    },
  ]);
  // Nobody else accepts it, not even the owner of the workspace.
  await expect(
    operationsOf(owner.cookie).appDrafts.acceptEdits({
      ...draft,
      version,
      ids: [first.id],
    }),
  ).rejects.toThrow('no longer there');

  expect(await accept([first.id])).toMatchObject({
    done: [expect.any(String)],
    failed: [],
    left: 1,
  });
  expect(await readSite()).toMatchObject({ title: 'Fresh bread' });
  expect(await accept([home])).toMatchObject({ left: 0 });
  expect(await appDrafts.list({ projectId })).toEqual([]);
  expect(await closedChanges(projectId)).toMatchObject([
    { kind: 'action', document: { pluginId: 'seo', action: 'saveSite' } },
    { kind: 'page', resourceId: home },
  ]);
});

it('keeps an action that was cut off, until it is accepted again', async () => {
  const { tokens, draft, use, accept, appDrafts } = await draftOfChanges([]);
  const { projectId } = draft;
  const list = async () =>
    (
      await useTool(tokens, 'ask_plugin', {
        projectId,
        pluginId: 'files',
        query: 'list',
      })
    ).value as { id: string; name: string }[];
  await use('use_plugin', {
    pluginId: 'files',
    action: 'write',
    input: { name: 'menu.tex', text: 'tasty' },
  });
  const { actions: writing } = await appDrafts.reviewEdits(draft);
  await accept([writing[0]!.id]);
  const [source] = await list();

  // The first PDF stays in flight past the time allowed for a retry.
  const isRunning = Promise.withResolvers<void>();
  const slowPdf =
    Promise.withResolvers<Awaited<ReturnType<typeof latex.makePdf>>>();
  vi.spyOn(latex, 'makePdf').mockImplementationOnce(() => {
    isRunning.resolve();

    return slowPdf.promise;
  });
  const again = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const next = { projectId, draftId: again.value.draftId as string };
  await useTool(tokens, 'use_plugin', {
    ...next,
    pluginId: 'latex',
    action: 'savePdf',
    input: { id: source!.id },
  });

  const acceptNext = async () => {
    const { actions, version } = await appDrafts.reviewEdits(next);

    return appDrafts.acceptEdits({
      ...next,
      version,
      ids: actions.map(({ id }) => id),
    });
  };

  const earlier = acceptNext().catch((error: unknown) => error);
  await isRunning.promise;

  expect((await appDrafts.reviewEdits(next)).actions).toMatchObject([
    { before: { wasStarted: true } },
  ]);
  // It could still be running, and would then be done twice.
  expect(await acceptNext()).toMatchObject({
    done: [],
    failed: [{ why: expect.stringContaining('may still be running') }],
    left: 1,
  });

  // A while later.
  await db.run(
    sql`UPDATE draft_changes SET document = json_set(document, '$.startedAt', 0) WHERE draft_id = ${next.draftId} AND kind = 'action'`,
  );
  expect(await acceptNext()).toMatchObject({ failed: [], left: 0 });
  slowPdf.resolve({ pdf: new TextEncoder().encode('Late PDF').buffer });
  expect(await earlier).toBeInstanceOf(Error);
  expect((await list()).map(({ name }) => name)).toEqual([
    'menu.pdf',
    'menu.tex',
  ]);
  expect(await appDrafts.list({ projectId })).toEqual([]);
});

it('does what plugins offer once a new app is there', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { value: app } = await useTool(tokens, 'create_app', {
    projectId,
    name: 'Shop',
  });
  const draft = { projectId, draftId: app.draftId as string };
  const input = { appId: app.appId };
  const readSite = async () =>
    (
      await useTool(tokens, 'ask_plugin', {
        projectId,
        pluginId: 'seo',
        query: 'site',
        input,
      })
    ).value;
  await useTool(tokens, 'use_plugin', {
    ...draft,
    pluginId: 'seo',
    action: 'saveSite',
    input: { ...input, details: { ...(await readSite()), title: 'My shop' } },
  });
  const { appDrafts } = operationsOf(person.cookie);
  const { version, actions } = await appDrafts.preview(draft);
  // The person sees what it will do before they add the app.
  expect(actions).toMatchObject([
    {
      plugin: 'SEO',
      before: { changedSince: false },
      values: expect.arrayContaining([{ label: 'Title', value: 'My shop' }]),
    },
  ]);

  expect(await appDrafts.accept({ ...draft, version })).toMatchObject({
    left: 0,
    failed: [],
  });
  expect(await readSite()).toMatchObject({ title: 'My shop' });
  expect(await appDrafts.list({ projectId })).toEqual([]);
});

it('leaves what a plugin does to the person once someone used the plugin since', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Mine');
  const tokens = await connect(person.cookie);
  const { agents, plugins, appDrafts } = operationsOf(person.cookie);
  await agents.setAccess({ access: 'direct' });
  const seo = { projectId, pluginId: 'seo' };
  const input = { appId: projectId };
  const { value: site } = await useTool(tokens, 'ask_plugin', {
    ...seo,
    query: 'site',
    input,
  });
  const titled = (title: string) => ({
    ...input,
    details: { ...site, title },
  });
  const { value: edits } = await useTool(tokens, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const draft = { projectId, draftId: edits.draftId as string };
  const { value: act } = await useTool(tokens, 'use_plugin', {
    ...draft,
    pluginId: 'seo',
    action: 'saveSite',
    input: titled('From the agent'),
  });
  const seen = await appDrafts.reviewEdits(draft);
  await plugins.run({
    ...seo,
    request: {
      kind: 'action',
      name: 'saveSite',
      input: titled('From a person'),
    },
  });

  expect((await useTool(tokens, 'apply_draft', draft)).value).toMatchObject({
    saved: [],
    waiting: [{ id: act.id, why: expect.stringContaining('since you') }],
  });
  const readTitle = async () =>
    (await useTool(tokens, 'ask_plugin', { ...seo, query: 'site', input }))
      .value.title;
  expect(await readTitle()).toBe('From a person');

  // The person has to have seen that, and can still do it.
  const accept = (version: string) =>
    appDrafts.acceptEdits({ ...draft, version, ids: [act.id] });
  await expect(accept(seen.version)).rejects.toThrow('changed');
  const review = await appDrafts.reviewEdits(draft);
  expect(review.actions).toMatchObject([{ before: { changedSince: true } }]);
  expect(await accept(review.version)).toMatchObject({ left: 0, failed: [] });
  expect(await readTitle()).toBe('From the agent');
});

it('uses an image of a draft as the icon of a site', async () => {
  const { person, projectId, draft, appId, use, upload } =
    await draftWithImages();
  const { appDrafts, assets } = operationsOf(person.cookie);
  const tokens = await connect(person.cookie);
  const readSite = async () =>
    (
      await useTool(tokens, 'ask_plugin', {
        projectId,
        pluginId: 'seo',
        query: 'site',
        input: { appId },
      })
    ).value;

  /** Uploads an image to a draft, and makes it the icon there. */
  async function setIcon(draftId: string) {
    const { value: prepared } = await use('prepare_image_upload', { draftId });
    const { assetId: icon } = (await upload(prepared.command, png, draftId))
      .value;
    const { value, error } = await use('use_plugin', {
      draftId,
      pluginId: 'seo',
      action: 'saveSite',
      input: { appId, details: { ...(await readSite()), icon } },
    });
    expect(error).toBeUndefined();

    return { icon, id: value.id as string };
  }

  const first = await setIcon(draft.draftId);
  const { version } = await appDrafts.preview(draft);
  await appDrafts.accept({ ...draft, version });
  expect(await readSite()).toMatchObject({ icon: first.icon });

  // Nothing else in the draft changes, and the image still comes along.
  const { value: edits } = await useTool(tokens, 'edit_app', {
    projectId,
    appId,
  });
  const second = await setIcon(edits.draftId);
  const review = await appDrafts.reviewEdits({
    projectId,
    draftId: edits.draftId,
  });
  expect(review.actions[0]?.values).toContainEqual({
    label: 'Icon',
    value: 'team',
  });
  expect(
    await appDrafts.acceptEdits({
      projectId,
      draftId: edits.draftId,
      version: review.version,
      ids: [second.id],
    }),
  ).toMatchObject({ left: 0, failed: [] });
  await clearDrafts(environment);
  expect(await readSite()).toMatchObject({ icon: second.icon });
  expect((await assets.list({ projectId })).map(({ id }) => id).sort()).toEqual(
    [first.icon, second.icon].sort(),
  );
});

/** A message to the MCP server that a project has. */
async function projectMessage(
  tokens: Tokens | undefined,
  projectId: string,
  method: string,
  params: object = {},
) {
  return backend.handleAgent(
    deliver(`/tools/${projectId}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': '2025-06-18',
        ...(tokens && bearer(tokens)),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    projectId,
  );
}

async function connectToTools(cookie: string) {
  const resource = `${origin}/tools`;
  const { url, code_verifier } = await allowTools(cookie, resource);
  const response = await token({
    grant_type: 'authorization_code',
    client_id: claudeCode,
    redirect_uri: callback,
    code: url.searchParams.get('code') ?? '',
    code_verifier,
    resource,
  });
  expect(response.status).toBe(200);

  return (await response.json()) as Tokens;
}

async function allowTools(cookie: string, resource: string) {
  const code_verifier = randomBytes(32).toString('base64url');
  const { url } = await authorize({
    cookie,
    verifier: code_verifier,
    resource,
    scope: 'tools:use offline_access',
  });
  const answer = await post(
    'oauth2/consent',
    { accept: true, oauth_query: requestIn(url) },
    cookie,
  );
  const finished: { url: string } = await answer.json();

  return { url: new URL(finished.url), code_verifier };
}

it('gives agents the tools of a project, which save everything or nothing', async () => {
  const person = await signUp();
  const [{ id: projectId }, { id: otherId }] = [
    await project(person.id, 'Menu'),
    await project(person.id, 'Other'),
  ];
  const { plugins, agentTools, jobs } = backend.operations({
    executionId: crypto.randomUUID(),
    headers: new Headers({ cookie: person.cookie }),
  });

  async function run(
    pluginId: string,
    kind: 'query' | 'action',
    name: string,
    input?: unknown,
  ) {
    const { answer } = await plugins.run({
      projectId,
      pluginId,
      request: { kind, name, input },
    });

    return answer as { id: string; name: string; content: string }[];
  }

  await run('files', 'action', 'write', { name: 'menu.tex', text: 'old' });
  await run('files', 'action', 'write', { name: 'menu.txt', text: 'old' });
  const files = await run('files', 'query', 'list');
  const [source, copy] = files.map(({ id }, index) => ({
    id: String(index),
    pluginId: 'files',
    kind: 'action' as const,
    name: 'replace',
    values: {
      id: { from: 'fixed' as const, value: id },
      content: { from: 'agent' as const, name: index ? 'copy' : 'source' },
    },
  }));
  const updating = {
    title: 'Update the menu',
    description: 'Replaces both files of the menu.',
    steps: [source, copy],
    waits: false,
  };
  await run('mcp-server', 'action', 'save', updating);
  const listing = {
    id: 'list',
    pluginId: 'files',
    kind: 'query' as const,
    name: 'list',
    values: {},
  };

  for (const wrong of [
    // Agents could not tell them apart.
    { ...updating, title: 'Update-the menu!' },
    // It would read what was there before the change.
    { ...updating, title: 'Late', steps: [source, listing] },
    // What the first one gave would be taken for the second one.
    {
      ...updating,
      title: 'Twice',
      steps: [listing, { ...source, id: 'list' }],
    },
  ]) {
    await expect(run('mcp-server', 'action', 'save', wrong)).rejects.toThrow();
  }

  // It says where to sign in, and Texivora's own access is not enough.
  const refused = await projectMessage(undefined, projectId, 'tools/list');
  const described = `${origin}/.well-known/oauth-protected-resource/tools`;
  expect(refused.status).toBe(401);
  expect(refused.headers.get('www-authenticate')).toContain(described);
  expect(
    await (await backend.handleAuth(deliver(described))).json(),
  ).toMatchObject({
    resource: `${origin}/tools`,
    scopes_supported: ['tools:use'],
  });
  const wrong = await connect(person.cookie);
  expect((await projectMessage(wrong, projectId, 'tools/list')).status).toBe(
    401,
  );

  const tokens = await connectToTools(person.cookie);
  expect((await message(bearer(tokens), 'tools/list', {})).status).toBe(401);

  async function namesIn(id: string) {
    const { result } = await readMessage(
      await projectMessage(tokens, id, 'tools/list'),
    );

    return result.tools.map(({ name }: { name: string }) => name);
  }

  async function use(name: string, input: object) {
    const { result } = await readMessage(
      await projectMessage(tokens, projectId, 'tools/call', {
        name,
        arguments: input,
      }),
    );

    return { isError: result.isError, text: result.content[0].text as string };
  }

  async function upload(value: string, text: string) {
    const { address, pass } = JSON.parse(
      (await use('prepare_upload', { tool: 'update_the_menu', value })).text,
    );
    const response = await backend.handlePluginFileUpload(
      new Request(address, {
        method: 'POST',
        headers: { authorization: `Bearer ${pass}` },
        body: text,
      }),
      projectId,
      'files',
    );
    expect(response.status).toBe(201);

    return ((await response.json()) as { id: string }).id;
  }

  expect(await namesIn(projectId)).toEqual([
    'update_the_menu',
    'prepare_upload',
  ]);
  expect(await namesIn(otherId)).toEqual([]);

  // The second file was never uploaded, so the first one stays too.
  const fresh = await upload('source', 'new');
  const failed = await use('update_the_menu', {
    source: fresh,
    copy: 'f'.repeat(64),
  });
  expect(failed.isError).toBe(true);
  expect(failed.text).toContain('Nothing was changed');
  expect(await run('files', 'query', 'list')).toEqual(files);
  const kept = `projects/${projectId}/plugins/files/${fresh}`;
  expect(await images.head(kept)).toBeNull();

  const done = await use('update_the_menu', {
    source: fresh,
    copy: await upload('copy', 'new copy'),
  });
  expect(done.isError).toBeFalsy();
  const now = await run('files', 'query', 'list');
  expect(now.map(({ content }) => content)).not.toContain(files[0]!.content);
  expect(now[0]!.content).toBe(fresh);
  const audit = await db
    .select({ agentId: auditEvents.agentId })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.applicationId, projectId),
        eq(auditEvents.operation, 'files.replace'),
      ),
    );
  expect(audit).toEqual([{ agentId: claudeCode }, { agentId: claudeCode }]);

  // With a tool that asks first, nothing changes until a person accepts it.
  const [tool] = await run('mcp-server', 'query', 'list');
  const { isOn: _, ...asking } = { ...tool!, isOn: true, waits: true };
  await run('mcp-server', 'action', 'save', asking);
  const wanted = { source: await upload('source', 'later'), copy: fresh };
  expect((await use('update_the_menu', { source: 'none' })).isError).toBe(true);
  expect((await use('update_the_menu', wanted)).text).toContain(
    `/projects/${projectId}/mcp`,
  );
  expect(await run('files', 'query', 'list')).toEqual(now);
  const [waiting] = await agentTools.waiting({ projectId });
  expect(waiting).toMatchObject({
    title: 'Update the menu',
    steps: [
      {
        values: [
          { label: 'File', value: 'menu.tex' },
          {
            label: 'Content',
            value: 'menu.tex',
            address: `/api/projects/${projectId}/plugin-files/files/${wanted.source}`,
          },
        ],
      },
      {},
    ],
  });
  expect(await jobs.list()).toMatchObject([
    { kind: 'call', id: waiting!.id, projectId },
  ]);
  const call = { projectId, id: waiting!.id, seen: waiting!.seen! };

  const stranger = await signUp();
  const theirs = operationsOf(stranger.cookie);
  await expect(theirs.agentTools.waiting({ projectId })).rejects.toThrow();
  await expect(theirs.agentTools.accept(call)).rejects.toThrow();

  await agentTools.accept(call);
  const later = await run('files', 'query', 'list');
  expect(later.map(({ content }) => content)).toEqual([wanted.source, fresh]);
  await expect(agentTools.accept(call)).rejects.toThrow('already');

  // Nobody accepts something else than what the tool did then.
  await use('update_the_menu', wanted);
  await run('mcp-server', 'action', 'save', { ...asking, steps: [source] });
  const [outdated] = await agentTools.waiting({ projectId });
  const old = { projectId, id: outdated!.id };
  expect(outdated!.problem).toContain('changed or turned off');
  await expect(agentTools.accept({ ...old, seen: call.seen })).rejects.toThrow(
    'changed or turned off',
  );
  await agentTools.discard(old);

  // What a step looks up is shown, and is what gets written.
  await run('files', 'action', 'write', { name: 'menu.tex', text: 'seen' });
  const { id: menu } = files.find(({ name }) => name === 'menu.tex')!;
  const copying = {
    ...asking,
    steps: [
      {
        id: 'read',
        pluginId: 'files',
        kind: 'query' as const,
        name: 'read',
        values: { id: { from: 'fixed' as const, value: menu } },
      },
      {
        id: 'write',
        pluginId: 'files',
        kind: 'action' as const,
        name: 'write',
        values: {
          name: { from: 'fixed' as const, value: 'copy.txt' },
          text: { from: 'step' as const, step: 'read', field: 'text' },
        },
      },
    ],
  };
  await run('mcp-server', 'action', 'save', copying);
  await use('update_the_menu', {});
  const [before] = await agentTools.waiting({ projectId });
  expect(before!.steps[1]!.values).toContainEqual({
    label: 'Text',
    value: 'seen',
  });
  await run('files', 'action', 'write', { name: 'menu.tex', text: 'unseen' });
  const copied = { projectId, id: before!.id };
  await expect(
    agentTools.accept({ ...copied, seen: before!.seen! }),
  ).rejects.toThrow('changed since you looked');
  const [after] = await agentTools.waiting({ projectId });
  await agentTools.accept({ ...copied, seen: after!.seen! });
  const written = (await run('files', 'query', 'list')).find(
    ({ name }) => name === 'copy.txt',
  )!;
  expect(await run('files', 'query', 'read', { id: written.id })).toMatchObject(
    { text: 'unseen' },
  );

  // Its person can discard what waits for a tool that is off.
  await use('update_the_menu', {});
  await run('mcp-server', 'action', 'setOn', { id: asking.id, isOn: false });
  const [stranded] = await agentTools.waiting({ projectId });
  expect(stranded).toMatchObject({ title: 'Update the menu', steps: [] });
  await agentTools.discard({ projectId, id: stranded!.id });
  expect(await agentTools.waiting({ projectId })).toEqual([]);
  await run('mcp-server', 'action', 'setOn', { id: asking.id, isOn: true });

  // One upload goes to two plugins, and what one makes of it to the other.
  await run('mcp-server', 'action', 'save', {
    ...asking,
    steps: [
      source,
      {
        id: 'make',
        pluginId: 'latex',
        kind: 'action' as const,
        name: 'makePdf',
        values: { source: { from: 'agent' as const, name: 'source' } },
      },
      {
        ...copy!,
        values: {
          ...copy!.values,
          content: { from: 'step' as const, step: 'make', field: 'pdf' },
        },
      },
    ],
  });
  await use('update_the_menu', { source: await upload('source', 'tasty') });
  const [making] = await agentTools.waiting({ projectId });
  const [, made, replaced] = making!.steps;
  // Nobody can download the files of LaTeX, as it keeps none.
  expect(made!.values).toEqual([{ label: 'Source', value: 'file' }]);
  expect(replaced!.values).toContainEqual({
    label: 'Content',
    value: 'From step 2',
  });
  await agentTools.accept({ projectId, id: making!.id, seen: making!.seen! });
  expect(
    await run('files', 'query', 'read', { id: copy!.values.id.value }),
  ).toMatchObject({ text: 'PDF of tasty' });
  const ofLatex = await images.list({
    prefix: `projects/${projectId}/plugins/latex/`,
  });
  expect(ofLatex.objects).toEqual([]);

  // It would make the PDF of what was there before.
  await run('mcp-server', 'action', 'save', {
    ...asking,
    waits: false,
    steps: [
      source,
      {
        id: 'make',
        pluginId: 'latex',
        kind: 'action' as const,
        name: 'savePdf',
        values: { id: source!.values.id },
      },
    ],
  });
  expect(
    JSON.stringify(
      await use('update_the_menu', { source: await upload('source', 'new') }),
    ),
  ).toContain('what an earlier step changes in Files');
  await run('mcp-server', 'action', 'save', {
    ...updating,
    id: asking.id,
  });

  // Someone who is not in the project gets nothing of it.
  const strange = await connectToTools(stranger.cookie);
  const nothing = await projectMessage(strange, projectId, 'tools/list');
  expect(nothing.status).toBe(403);
  expect(await nothing.text()).not.toContain('update_the_menu');

  // A tool also runs for the owner's agent, so nobody else can change it.
  await db.insert(applicationGrants).values({
    applicationId: projectId,
    userId: stranger.id,
    role: 'designer',
  });
  const shown = await readMessage(
    await projectMessage(strange, projectId, 'tools/list'),
  );
  expect(shown.result.tools[0].name).toBe('update_the_menu');
  const [last] = await run('mcp-server', 'query', 'list');

  for (const [name, input] of [
    ['save', { ...updating, id: last!.id }],
    ['save', { ...updating, title: 'Mine' }],
    ['setOn', { id: last!.id, isOn: false }],
    ['remove', { id: last!.id }],
  ]) {
    await expect(
      theirs.plugins.run({
        projectId,
        pluginId: 'mcp-server',
        request: { kind: 'action', name, input },
      }),
    ).rejects.toThrow('do not have access');
  }

  expect(await run('mcp-server', 'query', 'list')).toEqual([last]);
});

it('checks allowed files when uploading and when using each tool input', async () => {
  const person = await signUp();
  const { id: projectId } = await project(person.id, 'Documents');
  const { plugins } = backend.operations({
    executionId: crypto.randomUUID(),
    headers: new Headers({ cookie: person.cookie }),
  });

  function run(
    pluginId: string,
    kind: 'query' | 'action',
    name: string,
    input?: unknown,
    within = projectId,
  ) {
    return plugins.run({
      projectId: within,
      pluginId,
      request: { kind, name, input },
    });
  }

  await run('files', 'action', 'write', { name: 'source.tex', text: 'old' });
  await run('files', 'action', 'write', { name: 'copy.txt', text: 'old' });
  const { answer } = await run('files', 'query', 'list');
  const files = answer as { id: string; name: string }[];
  const tool = {
    title: 'Update documents',
    description: 'Replace the two files.',
    waits: false,
    steps: ['source.tex', 'copy.txt'].map((name, index) => ({
      id: name,
      pluginId: 'files',
      kind: 'action' as const,
      name: 'replace',
      values: {
        id: {
          from: 'fixed',
          value: files.find((file) => file.name === name)!.id,
        },
        content: index
          ? { from: 'agent', name: 'copy' }
          : {
              from: 'agent',
              name: 'source',
              allowedFiles: '.tex, application/pdf',
            },
      },
    })),
  };
  await run('mcp-server', 'action', 'save', tool);
  const tokens = await connectToTools(person.cookie);
  const { result } = await readMessage(
    await projectMessage(tokens, projectId, 'tools/list'),
  );
  expect(result.tools[0].inputSchema.properties.source.description).toContain(
    'Allowed files: .tex, application/pdf',
  );

  async function call(name: string, input: object, within = projectId) {
    const { result } = await readMessage(
      await projectMessage(tokens, within, 'tools/call', {
        name,
        arguments: input,
      }),
    );

    return { isError: result.isError, text: result.content[0].text as string };
  }

  async function prepare(value: string, within = projectId) {
    const result = await call(
      'prepare_upload',
      { tool: 'update_documents', value },
      within,
    );
    expect(result.isError, result.text).toBeFalsy();

    return JSON.parse(result.text) as {
      address: string;
      pass: string;
      allowedFiles?: string[];
    };
  }

  function upload(
    prepared: Awaited<ReturnType<typeof prepare>>,
    name: string,
    text: string,
    within = projectId,
  ) {
    const address = new URL(prepared.address);
    address.searchParams.set('name', name);

    return backend.handlePluginFileUpload(
      new Request(address, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${prepared.pass}`,
          'content-type': 'application/pdf',
        },
        body: text,
      }),
      within,
      'files',
    );
  }

  const source = await prepare('source');
  const copy = await prepare('copy');
  expect(source.allowedFiles).toEqual(['.tex', 'application/pdf']);
  expect(copy.allowedFiles).toBeUndefined();
  const wrongType = await upload(source, 'source.pdf', 'new');
  expect(wrongType.status).toBe(422);
  expect(await wrongType.json()).toMatchObject({
    message: expect.stringContaining('.tex, application/pdf'),
  });
  expect((await upload(source, 'source.pdf', '%PDF-1.7\n')).status).toBe(201);

  const unchecked = await upload(copy, 'copy.txt', 'new');
  expect(unchecked.status).toBe(201);
  const { id: uncheckedId } = (await unchecked.json()) as { id: string };
  expect(
    await call('update_documents', { source: uncheckedId, copy: uncheckedId }),
  ).toMatchObject({
    isError: true,
    text: expect.stringContaining('Upload “source” again'),
  });

  const checked = await upload(source, 'SOURCE.TEX', 'new');
  expect(checked.status).toBe(201);
  expect(await checked.json()).toMatchObject({ id: uncheckedId });
  expect(
    (await call('update_documents', { source: uncheckedId, copy: uncheckedId }))
      .isError,
  ).toBeFalsy();

  // The same person and the same bytes in a second project still need that
  // project's input to check the file.
  const { id: otherId } = await project(person.id, 'Other documents');

  for (const { name } of files) {
    await run('files', 'action', 'write', { name, text: 'old' }, otherId);
  }

  const { answer: otherAnswer } = await run(
    'files',
    'query',
    'list',
    undefined,
    otherId,
  );
  const otherFiles = otherAnswer as typeof files;
  await run(
    'mcp-server',
    'action',
    'save',
    {
      ...tool,
      steps: tool.steps.map((step) => ({
        ...step,
        values: {
          ...step.values,
          id: {
            from: 'fixed',
            value: otherFiles.find(({ name }) => name === step.id)!.id,
          },
        },
      })),
    },
    otherId,
  );
  const otherCopy = await upload(
    await prepare('copy', otherId),
    'copy.txt',
    'new',
    otherId,
  );
  expect(otherCopy.status).toBe(201);
  expect(await otherCopy.json()).toMatchObject({ id: uncheckedId });
  expect(
    await call(
      'update_documents',
      { source: uncheckedId, copy: uncheckedId },
      otherId,
    ),
  ).toMatchObject({
    isError: true,
    text: expect.stringContaining('Upload “source” again'),
  });
  expect(
    (
      await upload(
        await prepare('source', otherId),
        'source.tex',
        'new',
        otherId,
      )
    ).status,
  ).toBe(201);
  expect(
    (
      await call(
        'update_documents',
        { source: uncheckedId, copy: uncheckedId },
        otherId,
      )
    ).isError,
  ).toBeFalsy();

  const { answer: saved } = await run('mcp-server', 'query', 'list');
  const { id } = (saved as { id: string }[])[0]!;
  tool.steps[0]!.values.content.allowedFiles = '.md';
  await run('mcp-server', 'action', 'save', { ...tool, id });
  expect((await upload(source, 'source.tex', 'new')).status).toBe(401);
  expect(
    (await call('update_documents', { source: uncheckedId, copy: uncheckedId }))
      .isError,
  ).toBe(true);
});

it('lets the tools of a project add and change items, with everything else', async () => {
  const [person, client, viewer, stranger] = await Promise.all([
    signUp(),
    signUp(),
    signUp(),
    signUp(),
  ]);
  const { id: projectId } = await project(person.id, 'Blog');
  await db.insert(applicationGrants).values([
    { applicationId: projectId, userId: client.id, role: 'editor' },
    { applicationId: projectId, userId: viewer.id, role: 'viewer' },
  ]);
  const [part] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, projectId),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const title = crypto.randomUUID();
  const posts = await createCollections(db, person.id).createCollection(
    projectId,
    part!.id,
    {
      name: 'Posts',
      fields: [
        { id: title, name: 'Title', type: 'text', required: true },
        { id: crypto.randomUUID(), name: 'Body', type: 'long-text' },
        {
          id: crypto.randomUUID(),
          name: 'Date',
          type: 'date',
          // Publishing fills it in, so agents don't have to.
          required: true,
          autofill: 'published',
        },
      ],
    },
  );

  const as =
    (actorId: string) =>
    (
      pluginId: string,
      kind: 'query' | 'action',
      name: string,
      input?: unknown,
    ) =>
      createPluginServers(
        db,
        actorId,
        crypto.randomUUID(),
        undefined,
        images,
      ).run(projectId, pluginId, { kind, name, input });
  const owner = as(person.id);
  const items = (run = owner) =>
    run('collections', 'query', 'items', { collection: posts.id });
  const itemValues = {
    collection: { from: 'fixed' as const, value: posts.id },
    values: { from: 'agent' as const, name: 'post' },
    isPublished: { from: 'fixed' as const, value: true },
  };
  const writing = {
    id: 'write',
    pluginId: 'files',
    kind: 'action' as const,
    name: 'write',
    values: {
      name: { from: 'fixed' as const, value: 'last.txt' },
      text: { from: 'agent' as const, name: 'text' },
    },
  };

  for (const [name, steps] of [
    [
      'Add a post',
      [
        {
          id: 'add',
          pluginId: 'collections',
          kind: 'action' as const,
          name: 'add',
          values: itemValues,
        },
        writing,
      ],
    ],
    [
      'Change a post',
      [
        {
          id: 'change',
          pluginId: 'collections',
          kind: 'action' as const,
          name: 'change',
          values: {
            ...itemValues,
            item: { from: 'agent' as const, name: 'address' },
          },
        },
      ],
    ],
  ] as const) {
    await owner('mcp-server', 'action', 'save', {
      title: name,
      description: name,
      steps,
      waits: false,
    });
  }

  const tokens = await connectToTools(person.cookie);

  async function use(name: string, input: object) {
    const { result } = await readMessage(
      await projectMessage(tokens, projectId, 'tools/call', {
        name,
        arguments: input,
      }),
    );

    return { isError: !!result.isError, text: JSON.stringify(result.content) };
  }

  const post = { Title: 'Hello', Body: 'First' };
  expect(await use('add_a_post', { post, text: 'one' })).toMatchObject({
    isError: false,
  });
  const {
    items: [hello],
  } = (await items()) as { items: { id: string }[] };
  const values = { ...post, Date: expect.any(String) };
  expect(hello).toEqual({
    id: hello!.id,
    title: 'Hello',
    address: 'hello',
    isPublished: true,
    values,
  });
  const files = await owner('files', 'query', 'list');
  expect(files).toMatchObject([{ name: 'last.txt' }]);

  // The agent can correct what it got wrong, and nothing of it is saved.
  for (const [wrong, reason] of [
    [{ Titel: 'Hi' }, 'There are: Title, Body, Date'],
    [{ Body: 'Without a title' }, 'Title'],
  ] as const) {
    const answer = await use('add_a_post', { post: wrong, text: 'two' });
    expect(answer.isError).toBe(true);
    expect(answer.text).toContain(reason);
  }

  expect(await items()).toEqual({ items: [hello], total: 1 });
  expect(await owner('files', 'query', 'list')).toEqual(files);

  expect(
    await use('change_a_post', { post: { Body: 'Better' }, address: 'hello' }),
  ).toMatchObject({ isError: false });
  expect(await items()).toEqual({
    items: [{ ...hello, values: { ...values, Body: 'Better' } }],
    total: 1,
  });
  expect(
    (await use('change_a_post', { post, address: 'gone' })).text,
  ).toContain('Posts has no item');
  const audit = await db
    .select({ operation: auditEvents.operation, agent: auditEvents.agentId })
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.applicationId, projectId),
        sql`${auditEvents.operation} LIKE 'item.%'`,
      ),
    )
    .orderBy(sql`rowid`);
  expect(audit).toEqual(
    ['item.created', 'item.published', 'item.saved', 'item.published'].map(
      (operation) => ({ operation, agent: claudeCode }),
    ),
  );

  // Who can change items can do it here, and nobody else.
  const added = {
    collection: posts.id,
    values: { Title: 'Draft' },
    isPublished: false,
  };
  expect(
    await as(client.id)('collections', 'action', 'add', added),
  ).toMatchObject({ isPublished: false });

  // An address can look like the ID of another item.
  await owner('collections', 'action', 'add', {
    ...added,
    values: { Title: hello!.id },
  });
  await expect(
    owner('collections', 'action', 'change', { ...added, item: hello!.id }),
  ).rejects.toThrow('the address of another');

  for (const id of [viewer.id, stranger.id]) {
    const run = as(id);

    for (const attempt of [
      () => items(run),
      () => run('collections', 'action', 'add', added),
      () =>
        run('collections', 'action', 'change', { ...added, item: hello!.id }),
    ]) {
      await expect(attempt()).rejects.toMatchObject({ code: 'access_denied' });
    }
  }

  const { id: otherId } = await project(stranger.id, 'Other');
  await expect(
    createPluginServers(db, stranger.id).run(otherId, 'collections', {
      kind: 'query',
      name: 'items',
      input: { collection: posts.id },
    }),
  ).rejects.toThrow('does not have this collection');
});
