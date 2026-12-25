import { createHash, randomBytes } from 'node:crypto';
import { type APIRequestContext, expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import { createAccount, waitForHydration } from './helpers';

const agent = 'https://claude.ai/oauth/claude-code-client-metadata';
const callback = 'http://localhost:6001/callback';

/** The address an agent opens in the browser, and what it keeps to itself. */
function agentSignIn() {
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL('/api/auth/oauth2/authorize', studioOrigin);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: agent,
    redirect_uri: callback,
    scope: 'projects:read offline_access',
    // Studio must hand this back unchanged, whatever it looks like.
    state: '1234567890123456789012',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${studioOrigin}/mcp`,
  }).toString();

  return { url: url.href, verifier };
}

function listProjects(request: APIRequestContext, token: string) {
  return request.post('/mcp', {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'list_projects', arguments: {} },
    },
  });
}

test('someone signs in to connect an agent, and disconnects it in Settings', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  const email = `agent-${crypto.randomUUID().slice(0, 8)}@example.test`;
  await createAccount(page, email, 'Agent tester');
  await page.context().clearCookies();
  await page.route(`${callback}**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Back in the agent' }),
  );

  // Signed out, so the person signs in first.
  const { url, verifier } = agentSignIn();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/login\?/);
  await waitForHydration(page);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(
    page.getByRole('heading', { name: 'Connect an agent?' }),
  ).toBeVisible({ timeout: 20000 });
  await waitForHydration(page);
  await expect(
    page.getByText('Claude Code (claude.ai) asks to:'),
  ).toBeVisible();
  await expect(page.getByText(`You’re signed in as ${email}.`)).toBeVisible();
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText('Back in the agent')).toBeVisible();

  const answer = new URL(page.url()).searchParams;
  expect(answer.get('state')).toBe('1234567890123456789012');
  const granted = await request.post('/api/auth/oauth2/token', {
    form: {
      grant_type: 'authorization_code',
      client_id: agent,
      redirect_uri: callback,
      code: answer.get('code') ?? '',
      code_verifier: verifier,
      resource: `${studioOrigin}/mcp`,
    },
  });
  const { access_token: token } = await granted.json();
  expect((await listProjects(request, token)).status()).toBe(200);

  // Connecting again asks again, and the person can say no.
  await page.goto(agentSignIn().url, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Don’t allow' }).click();
  await expect(page.getByText('Back in the agent')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('error')).toBe('access_denied');

  await page.goto('/settings/agents', { waitUntil: 'domcontentloaded' });
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(
    settings.getByText(`codex mcp add texivora --url ${studioOrigin}/mcp`),
  ).toHaveCount(2, { timeout: 20000 });
  await settings
    .getByRole('button', { name: 'Disconnect Claude Code' })
    .click({ timeout: 20000 });
  await expect(settings.getByText('No agent is connected.')).toBeVisible();
  expect((await listProjects(request, token)).status()).toBe(401);
});

test('an agent that is not approved never reaches the question', async ({
  page,
}) => {
  await createAccount(
    page,
    `agent-${crypto.randomUUID().slice(0, 8)}@example.test`,
    'Agent tester',
  );
  const url = new URL(agentSignIn().url);
  url.searchParams.set('client_id', 'https://example.com/agent.json');
  const response = await page.goto(url.href);
  expect(response?.status()).toBe(400);
  await expect(page).not.toHaveURL(/connect-agent/);

  // Nor does opening the page by hand.
  await page.goto('/connect-agent?client_id=https://example.com/agent.json', {
    waitUntil: 'domcontentloaded',
  });
  await expect(page.getByRole('alert')).toContainText(
    'Texivora can’t connect this agent.',
  );
  await expect(page.getByRole('button', { name: 'Allow' })).toHaveCount(0);
});
