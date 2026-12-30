import { createHash, randomBytes } from 'node:crypto';
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  projectResource,
  waitForHydration,
} from './helpers';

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
    scope: 'projects:read drafts:write offline_access',
    // Studio must hand this back unchanged, whatever it looks like.
    state: '1234567890123456789012',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    resource: `${studioOrigin}/mcp`,
  }).toString();

  return { url: url.href, verifier };
}

function callTool(
  request: APIRequestContext,
  token: string,
  name: string,
  input: object = {},
) {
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
      params: { name, arguments: input },
    },
  });
}

function listProjects(request: APIRequestContext, token: string) {
  return callTool(request, token, 'list_projects');
}

/** What a tool answers, once it worked. */
async function toolAnswer(
  request: APIRequestContext,
  token: string,
  name: string,
  input: object,
) {
  const text = await (await callTool(request, token, name, input)).text();
  const { result } = JSON.parse(/^data: (\{.*)$/m.exec(text)?.[1] ?? text);
  expect(result.isError, text).toBeFalsy();

  return JSON.parse(result.content[0].text);
}

/** Has the browser show a page of its own where the agent waits. */
function answerAsAgent(page: Page) {
  return page.route(`${callback}**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: 'Back in the agent' }),
  );
}

/** Trades the code in the agent's address for its access. */
async function agentAccess(
  request: APIRequestContext,
  address: string,
  verifier: string,
) {
  const granted = await request.post('/api/auth/oauth2/token', {
    form: {
      grant_type: 'authorization_code',
      client_id: agent,
      redirect_uri: callback,
      code: new URL(address).searchParams.get('code') ?? '',
      code_verifier: verifier,
      resource: `${studioOrigin}/mcp`,
    },
  });
  const { access_token: token } = await granted.json();

  return token as string;
}

/** Connects the agent to the account that is signed in. */
async function connectAgent(page: Page, request: APIRequestContext) {
  await answerAsAgent(page);
  const { url, verifier } = agentSignIn();
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Allow', exact: true }).click();
  await expect(page.getByText('Back in the agent')).toBeVisible();

  return agentAccess(request, page.url(), verifier);
}

test('someone signs in to connect an agent, and disconnects it in Settings', async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  const email = `agent-${crypto.randomUUID().slice(0, 8)}@example.test`;
  await createAccount(page, email, 'Agent tester');
  await page.context().clearCookies();
  await answerAsAgent(page);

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
  const token = await agentAccess(request, page.url(), verifier);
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

test('someone reviews the themes their agent proposes, and saves one', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `agent-${crypto.randomUUID().slice(0, 8)}@example.test`,
    'Agent tester',
  );
  const workspace = await createWorkspace(page, 'Agent workspace');
  await createApplication(page, workspace, 'Agent project');
  const token = await connectAgent(page, request);

  const [{ id: projectId }] = await toolAnswer(
    request,
    token,
    'list_projects',
    {},
  );
  const { revision, theme } = await toolAnswer(request, token, 'read_theme', {
    projectId,
  });
  const proposed = {
    ...theme,
    colors: [
      ...theme.colors.map((color: { role?: string }) =>
        color.role === 'primary' ? { ...color, light: '#0f766e' } : color,
      ),
      {
        id: 'tok_color_gold',
        name: 'Gold',
        light: '#d4a017',
        dark: '#d4a017',
      },
    ],
  };
  const { reviewAt } = await toolAnswer(request, token, 'propose_theme', {
    projectId,
    revision,
    theme: proposed,
  });

  // The address opens the review, with only what the agent changes.
  await page.goto(reviewAt, { waitUntil: 'domcontentloaded' });
  const review = page.getByRole('dialog', { name: 'Review theme changes' });
  await expect(review).toContainText('Claude Code proposed', {
    timeout: 20000,
  });
  await expect(review.getByRole('listitem')).toHaveCount(2);

  // Until it is accepted, the project keeps its own theme.
  expect(
    await toolAnswer(request, token, 'read_theme', { projectId }),
  ).toMatchObject({ revision, theme });

  // Only the new color is taken, and the theme is saved with it.
  await review.getByRole('checkbox', { name: 'Primary', exact: true }).click();
  await review.getByRole('button', { name: 'Accept 1 of 2' }).click();
  await expect(review).toHaveCount(0);
  await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/proposal=/);
  const primary = page.getByLabel('Color 5 light', { exact: true });
  const before = theme.colors[4].light;
  await expect(primary).toHaveValue(before);
  await expect(page.getByLabel('Color 8 name', { exact: true })).toHaveValue(
    'Gold',
  );

  // The theme moved on, so the same proposal no longer opens.
  await page.goto(reviewAt, { waitUntil: 'domcontentloaded' });
  await expect(review.getByRole('alert')).toContainText(
    'The theme changed after this was proposed.',
    { timeout: 20000 },
  );
  await page.keyboard.press('Escape');
  await expect(review).toHaveCount(0);
  await expect(primary).toHaveValue(before);

  // Asking the agent from the import steps opens what it proposes by itself,
  // and accepting that keeps an unsaved change it knows nothing about.
  const dialog = page.getByRole('dialog', { name: 'Import theme' });
  const primaryDark = page.getByLabel('Color 5 dark', { exact: true });
  await primaryDark.fill('#5eead4');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await dialog.getByRole('button', { name: 'Get the prompt' }).click();
  const prompt = dialog.getByText('my Texivora project “Agent project”');
  await expect(prompt).toContainText(`${studioOrigin}/mcp`);
  await expect(prompt).toContainText('Ask me before you start');
  await dialog
    .getByLabel('What should it look like?')
    .fill('Like acme.com, but warmer');
  await expect(prompt).toContainText('What I want: Like acme.com, but warmer');

  const proposePrimary = async (light: string) => {
    const current = await toolAnswer(request, token, 'read_theme', {
      projectId,
    });
    await toolAnswer(request, token, 'propose_theme', {
      projectId,
      revision: current.revision,
      theme: {
        ...current.theme,
        colors: current.theme.colors.map((color: { role?: string }) =>
          color.role === 'primary' ? { ...color, light } : color,
        ),
      },
    });
  };

  await proposePrimary('#b45309');
  await expect(dialog).toHaveCount(0, { timeout: 20000 });
  await review.getByRole('button', { name: 'Accept all' }).click();
  await expect(review).toHaveCount(0);
  await expect(primary).toHaveValue('#b45309');
  await expect(primaryDark).toHaveValue('#5eead4');
  // Nothing was saved, because that would save the person's own edit too.
  await expect(page.getByRole('button', { name: 'Save theme' })).toBeEnabled();
});

test('someone looks through the app their agent built, and adds it', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `agent-${crypto.randomUUID().slice(0, 8)}@example.test`,
    'Agent tester',
  );
  const workspace = await createWorkspace(page, 'Agent workspace');
  await createApplication(page, workspace, 'Agent project');
  const token = await connectAgent(page, request);
  const [{ id: projectId }] = await toolAnswer(
    request,
    token,
    'list_projects',
    {},
  );
  const { draftId, homePageId, reviewAt } = await toolAnswer(
    request,
    token,
    'create_app',
    { projectId, name: 'Portfolio' },
  );
  const draft = { projectId, draftId };
  const about = await toolAnswer(request, token, 'create_page', {
    ...draft,
    name: 'About',
    edits: [
      {
        do: 'add',
        elements: [
          { id: 'us', parentId: 'root', type: 'text', text: 'Who we are' },
        ],
      },
    ],
  });
  await toolAnswer(request, token, 'edit_page', {
    ...draft,
    pageId: homePageId,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'more',
            parentId: 'root',
            type: 'text',
            text: 'More about us',
            action: { type: 'navigate', pageId: about.pageId },
          },
        ],
      },
    ],
  });

  // The address the agent passes on shows a site that works.
  await page.goto(reviewAt, { waitUntil: 'domcontentloaded' });
  const frame = page.locator('iframe[title="Portfolio preview"]');
  await expect(frame).toHaveAttribute('aria-busy', 'false', { timeout: 20000 });
  await expect(frame).toBeInViewport({ ratio: 1 });
  await frame
    .contentFrame()
    .getByRole('link', { name: 'More about us' })
    .click();
  await expect(frame.contentFrame().getByText('Who we are')).toBeVisible();

  // What the agent changes meanwhile shows by itself.
  await toolAnswer(request, token, 'edit_page', {
    ...draft,
    pageId: about.pageId,
    edits: [{ do: 'change', id: 'us', set: { text: 'Who we really are' } }],
  });
  await expect(frame.contentFrame().getByText('Who we really are')).toBeVisible(
    { timeout: 20000 },
  );
  await page
    .getByRole('toolbar', { name: 'Project bar' })
    .getByRole('button', { name: 'Add to project' })
    .click();
  await expect(page).toHaveURL(/\/apps\//);
  await expect(page.getByText('Added Portfolio')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Drafts' })).toHaveCount(0);
});

test('someone accepts what a plugin does for their agent', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `agent-${crypto.randomUUID().slice(0, 8)}@example.test`,
    'Agent tester',
  );
  const workspace = await createWorkspace(page, 'Agent workspace');
  await createApplication(page, workspace, 'Bakery');
  const token = await connectAgent(page, request);
  const [{ id: projectId }] = await toolAnswer(
    request,
    token,
    'list_projects',
    {},
  );
  const { draftId, reviewAt } = await toolAnswer(request, token, 'edit_app', {
    projectId,
    appId: projectId,
  });
  const seo = { projectId, pluginId: 'seo' };
  const input = { appId: projectId };
  const details = await toolAnswer(request, token, 'ask_plugin', {
    ...seo,
    query: 'site',
    input,
  });
  await toolAnswer(request, token, 'use_plugin', {
    ...seo,
    draftId,
    action: 'saveSite',
    input: { ...input, details: { ...details, title: 'Fresh bread' } },
  });

  await page.goto(reviewAt, { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('definition').filter({ hasText: 'Fresh bread' }),
  ).toBeVisible({ timeout: 20000 });
  await page
    .getByRole('toolbar', { name: 'Project bar' })
    .getByRole('button', { name: /^Accept/ })
    .click();
  await expect(page.getByRole('navigation', { name: 'Drafts' })).toHaveCount(0);
  await dismissPublishOffer(page);
  await (await projectResource(page, 'SEO')).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Fresh bread',
  );
});

test('someone looks back at what their agent changed, and brings back how it was', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `agent-${crypto.randomUUID().slice(0, 8)}@example.test`,
    'Agent tester',
  );
  const workspace = await createWorkspace(page, 'Agent workspace');
  await createApplication(page, workspace, 'Bakery', 'website');
  const token = await connectAgent(page, request);
  const [{ id: projectId }] = await toolAnswer(
    request,
    token,
    'list_projects',
    {},
  );
  const { apps } = await toolAnswer(request, token, 'read_project', {
    projectId,
  });
  const { draftId, reviewAt } = await toolAnswer(request, token, 'edit_app', {
    projectId,
    appId: projectId,
  });
  await toolAnswer(request, token, 'edit_page', {
    projectId,
    draftId,
    pageId: apps[0].pages[0].id,
    edits: [
      {
        do: 'add',
        elements: [
          { id: 'fresh', parentId: 'root', type: 'text', text: 'Fresh bread' },
        ],
      },
    ],
  });
  await page.goto(reviewAt, { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('toolbar', { name: 'Project bar' })
    .getByRole('button', { name: /^Accept/ })
    .click({ timeout: 20000 });
  await expect(page.getByRole('navigation', { name: 'Drafts' })).toHaveCount(0);
  await dismissPublishOffer(page);

  await (await projectResource(page, 'Activity')).click();
  await page.getByRole('link', { name: 'Changed “Web app”' }).click();
  const after = page.locator('iframe[title$="after the changes"]');
  await expect(after.contentFrame().getByText('Fresh bread')).toBeVisible({
    timeout: 20000,
  });
  await page
    .getByRole('radiogroup', { name: 'Version' })
    .getByText('Before')
    .click();
  const before = page.locator('iframe[title$="before the changes"]');
  await expect(before).toHaveAttribute('aria-busy', 'false', {
    timeout: 20000,
  });
  await expect(before.contentFrame().getByText('Fresh bread')).toHaveCount(0);

  await page.getByRole('button', { name: 'Bring back' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Bring back' })
    .click();
  await expect(page.getByText('Brought back Home')).toBeVisible();

  await page.getByRole('link', { name: 'Back to Activity' }).click();
  await expect(
    page.getByRole('link', { name: 'Changed the page “Home”' }),
  ).toBeVisible();
});
