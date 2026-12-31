import { createHash, randomBytes } from 'node:crypto';
import { type APIRequestContext, expect, type Page } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import { waitForHydration } from './helpers';

const agent = 'https://claude.ai/oauth/claude-code-client-metadata';
const callback = 'http://localhost:6001/callback';

/** The two servers that agents connect to, and what each lets them do. */
const texivora = { path: '/mcp', scope: 'projects:read drafts:write' };
export const projectTools = { path: '/tools', scope: 'tools:use' };

/** The address an agent opens in the browser, and what it keeps to itself. */
export function agentSignIn({ path, scope } = texivora) {
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL('/api/auth/oauth2/authorize', studioOrigin);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: agent,
    redirect_uri: callback,
    scope: `${scope} offline_access`,
    // Studio must hand this back unchanged, whatever it looks like.
    state: '1234567890123456789012',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${studioOrigin}${path}`,
  }).toString();

  return { url: url.href, verifier };
}

export function callTool(
  request: APIRequestContext,
  token: string,
  name: string,
  input: object = {},
  address = texivora.path,
) {
  return request.post(address, {
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
    },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: input },
    },
  });
}

/** What a tool answers, once it worked. */
export async function toolAnswer(
  request: APIRequestContext,
  token: string,
  name: string,
  input: object,
  address?: string,
) {
  const text = await (
    await callTool(request, token, name, input, address)
  ).text();
  const { result } = JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text);
  expect(result.isError, text).toBeFalsy();

  return JSON.parse(result.content[0].text);
}

/** Has the browser show a page of its own where the agent waits. */
export function answerAsAgent(page: Page) {
  return page.route(`${callback}**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Back in the agent' }),
  );
}

/** Trades the code in the agent's address for its access. */
export async function agentAccess(
  request: APIRequestContext,
  address: string,
  verifier: string,
  { path } = texivora,
) {
  const granted = await request.post('/api/auth/oauth2/token', {
    form: {
      grant_type: 'authorization_code',
      client_id: agent,
      redirect_uri: callback,
      code: new URL(address).searchParams.get('code') ?? '',
      code_verifier: verifier,
      resource: `${studioOrigin}${path}`,
    },
  });
  const { access_token: token } = await granted.json();

  return token as string;
}

/** Connects the agent to the account that is signed in. */
export async function connectAgent(
  page: Page,
  request: APIRequestContext,
  server = texivora,
) {
  await answerAsAgent(page);
  const { url, verifier } = agentSignIn(server);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText('Back in the agent')).toBeVisible();

  return agentAccess(request, page.url(), verifier, server);
}
