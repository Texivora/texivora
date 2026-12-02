import { expect, type Page, test } from '@playwright/test';

async function register(page: Page, email: string, name: string) {
  await page.goto('/login');
  await page.getByRole('link', { name: 'New here? Create an account' }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Applications', exact: true }),
  ).toBeVisible();
}

async function emailLink(page: Page, email: string, subject: string) {
  async function findMessage() {
    const response = await page.request.get(
      'http://127.0.0.1:8025/api/v1/messages',
    );
    const data = await response.json();

    return data.messages.find(
      (message: { Subject: string; To: { Address: string }[] }) =>
        message.Subject === subject &&
        message.To.some((recipient) => recipient.Address === email),
    );
  }

  await expect.poll(async () => Boolean(await findMessage())).toBe(true);
  const message = await findMessage();
  const response = await page.request.get(
    `http://127.0.0.1:8025/api/v1/message/${message.ID}`,
  );
  const body = await response.json();
  const link = body.Text.match(/http:\/\/localhost:3000\/\S+/)?.[0];

  if (!link) {
    throw new Error('Email did not contain an application link.');
  }

  return link;
}

async function manageWorkspaces(page: Page) {
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: 'Manage workspaces…', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Workspaces', exact: true }),
  ).toBeVisible();
}

async function pageAction(page: Page, name: string) {
  await page
    .locator('main [data-slot="page-header"]')
    .getByRole('link', { name, exact: true })
    .click();
}

async function expectContentLayout(page: Page, title: string) {
  const header = page.locator('main [data-slot="page-header"]');
  await expect(header).toHaveCount(1);
  await expect(
    header.getByRole('heading', { name: title, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'Toggle Sidebar' }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'More actions' }),
  ).toBeVisible();
  await expect(header.getByText('Studio', { exact: true })).toHaveCount(0);
  await expect
    .poll(() =>
      header.evaluate((element) => element.getBoundingClientRect().top),
    )
    .toBe(0);
  const main = await page.locator('main').boundingBox();
  const content = await page
    .locator('main [data-slot="page-content"]')
    .boundingBox();
  expect(content?.x).toBe(main?.x);
  expect(content?.width).toBe(main?.width);
}

async function createWorkspace(page: Page, name: string) {
  await manageWorkspaces(page);
  await pageAction(page, 'New workspace');
  await expect(page).toHaveURL(/editor=new/);
  await expect(
    page.getByRole('dialog', { name: 'New workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/editor=new/);
  await page.goBack();
  await expect(
    page.getByRole('dialog', { name: 'New workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await expectContentLayout(page, name);

  return new URL(page.url()).pathname;
}

async function createApplication(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: 'Add application', exact: true })
    .click();
  await expect(page).toHaveURL(/panel=create-application/);
  await expect(
    page.getByRole('dialog', { name: 'Register application', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'Register application', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'Register application', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Application name').fill(name);
  await page.getByLabel('External URL').fill('https://example.com');
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await expectContentLayout(page, name);

  return new URL(page.url()).pathname;
}

test('dedicated application routes enforce invitation scope, direct denial and revocation', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `owner-${suffix}@example.test`, 'Test owner');
  const workspaceName = `Workspace ${suffix}`;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const firstName = `Application ${suffix}`;
  const firstUrl = await createApplication(page, firstName);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: firstName, level: 1, exact: true }),
  ).toBeVisible();
  await pageAction(page, 'Manage application');
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  await expect(page.getByLabel('Application name')).toHaveValue(firstName);
  const updatedName = `Updated ${suffix}`;
  await page.getByLabel('Application name').fill(updatedName);
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(
    page.getByRole('heading', { name: updatedName, level: 1, exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: `Back to ${workspaceName}`, exact: true })
    .click();
  const siblingName = `Sibling ${suffix}`;
  const siblingUrl = await createApplication(page, siblingName);
  await pageAction(page, 'Manage application');
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  await expect(page.getByLabel('Application name')).toHaveValue(siblingName);
  const privateName = `Private sibling ${suffix}`;
  await page.getByLabel('Application name').fill(privateName);
  const mutationPromise = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      decodeURIComponent(request.postData() ?? '').includes(privateName),
  );
  await page.getByRole('button', { name: 'Save application' }).click();
  const ownerMutation = await mutationPromise;
  await expect(
    page.getByRole('heading', { name: privateName, level: 1, exact: true }),
  ).toBeVisible();
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  const clientEmail = `client-${suffix}@example.test`;
  await register(clientPage, clientEmail, 'Test client');
  await page
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: updatedName, exact: true })
    .click();
  await expect(page).toHaveURL(firstUrl);
  await expect(
    page.getByRole('heading', { name: updatedName, level: 1, exact: true }),
  ).toBeVisible();
  await pageAction(page, 'Share application');
  await expect(page).toHaveURL(/panel=sharing/);
  await expect(
    page.getByRole('dialog', { name: 'Share application', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'Share application', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'Share application', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Client email').fill(clientEmail);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Invitation sent. It expires in 48 hours.',
  );
  const invitationLink = await emailLink(
    page,
    clientEmail,
    'An application has been shared with you',
  );
  await clientPage.goto(invitationLink);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    clientPage.getByRole('heading', { name: updatedName, exact: true }),
  ).toBeVisible();
  await clientPage
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: updatedName, exact: true })
    .click();
  await expect(clientPage).toHaveURL(firstUrl);
  await expect(
    clientPage.getByRole('link', { name: 'Manage application' }),
  ).toHaveCount(0);
  await expect(
    clientPage.getByRole('button', { name: 'More actions' }),
  ).toHaveCount(0);
  await clientPage.goto(
    firstUrl.replace('/applications/', '/settings/applications/'),
  );
  const clientSettings = clientPage.getByRole('dialog', {
    name: 'Settings',
    exact: true,
  });
  await expect(
    clientSettings.getByText(
      'You need workspace owner access to manage this application.',
    ),
  ).toBeVisible();
  await expect(clientSettings.getByLabel('Application name')).toHaveCount(0);
  await clientSettings
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Applications/ })
    .click();
  await expect(
    clientSettings.getByText('No applications found.'),
  ).toBeVisible();
  await clientPage.keyboard.press('Escape');

  await expect(
    clientPage.getByRole('link', { name: 'Add application', exact: true }),
  ).toHaveCount(0);
  const denied = await clientPage.request.post(ownerMutation.url(), {
    headers: {
      'content-type':
        ownerMutation.headers()['content-type'] ?? 'application/json',
      origin: 'http://localhost:3000',
    },
    data: ownerMutation.postData(),
  });
  expect(await denied.text()).toContain(
    'You do not have access to this resource.',
  );
  await clientPage.goto(siblingUrl);
  await expect(
    clientPage.getByRole('heading', { name: 'Application unavailable' }),
  ).toBeVisible();
  await expect(
    clientPage.getByRole('navigation', { name: 'Application navigation' }),
  ).not.toContainText(privateName);
  await clientPage.goto(workspaceUrl);
  await expect(
    clientPage.getByRole('heading', { name: 'Workspace unavailable' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Refresh access', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Revoke access', exact: true })
    .click();
  await expect(page.getByRole('status')).toHaveText('Access revoked.');
  await clientPage.goto(firstUrl);
  await expect(
    clientPage.getByRole('heading', { name: 'Application unavailable' }),
  ).toBeVisible();
  await clientPage.goto(invitationLink);
  await expect(clientPage.getByRole('alert')).toContainText('already used');
  await expect(
    clientPage.getByRole('button', { name: 'Accept invitation' }),
  ).toHaveCount(0);
  await clientContext.close();
  await page.getByRole('button', { name: 'Close sharing' }).click();
  await page.screenshot({
    path: 'test-results/studio-application.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
test('login and signup have dedicated routes in the same auth shell', async ({
  page,
}) => {
  await page.goto('/signup');
  await expect(
    page.getByRole('heading', { name: 'Create your account.' }),
  ).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeEnabled();
  await page.screenshot({ path: 'test-results/signup.png', fullPage: true });
  const shell = await page.locator('main').elementHandle();
  await page
    .getByRole('link', { name: 'Already have an account? Sign in' })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole('heading', { name: 'Welcome back.' }),
  ).toBeVisible();
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await expect(page.getByLabel('Your name')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: 'test-results/login-mobile.png',
    fullPage: true,
  });
});

test('sidebar lists only the selected workspace applications and preserves the Studio shell', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `sidebar-${suffix}@example.test`, 'Workspace owner');
  await expect(
    page
      .getByRole('button', { name: 'Switch workspace', exact: true })
      .locator('img'),
  ).toBeVisible();
  const firstWorkspace = `First ${suffix}`;
  const firstWorkspaceUrl = await createWorkspace(page, firstWorkspace);
  const addApplication = page
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: 'Add application', exact: true });
  await expect(addApplication).toHaveText('Add application');
  await expect(addApplication).toHaveAttribute(
    'data-slot',
    'sidebar-menu-button',
  );
  await expect(page.locator('[data-slot="workspace-heading"]')).toHaveText(
    firstWorkspace,
  );
  await expect(
    page
      .getByRole('button', { name: 'Switch workspace' })
      .locator('[data-slot="avatar-fallback"]'),
  ).toHaveText('F');
  const firstApp = `First application ${suffix}`;
  const firstAppUrl = await createApplication(page, firstApp);
  await expect(addApplication).toHaveText('');
  await expect(addApplication).toHaveAttribute(
    'data-slot',
    'sidebar-group-action',
  );
  const applicationNavigation = page.getByRole('navigation', {
    name: 'Application navigation',
  });
  const labelBox = await applicationNavigation
    .locator('[data-slot="sidebar-group-label"]')
    .boundingBox();
  const actionBox = await addApplication.boundingBox();
  expect(labelBox && actionBox && actionBox.x > labelBox.x).toBe(true);
  const secondWorkspace = `Second ${suffix}`;
  const secondWorkspaceUrl = await createWorkspace(page, secondWorkspace);
  const secondApp = `Second application ${suffix}`;
  await createApplication(page, secondApp);
  const nav = page.getByRole('navigation', { name: 'Application navigation' });
  await expect(
    nav.getByRole('link', { name: secondApp, exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toHaveCount(0);
  await expect(
    nav.getByRole('link', { name: 'Applications', exact: true }),
  ).toHaveCount(0);
  await expect(
    nav.getByRole('link', { name: 'Workspaces', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('[data-slot="sidebar-header"] img')).toHaveCount(0);
  const shell = await page
    .locator('[data-slot="sidebar-header"]')
    .elementHandle();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(
    page
      .getByRole('menuitem', { name: firstWorkspace, exact: true })
      .locator('[data-slot="application-count"]'),
  ).toHaveText('1');
  await expect(
    page
      .getByRole('menuitem', { name: secondWorkspace, exact: true })
      .locator('[data-slot="application-count"]'),
  ).toHaveText('1');
  await page
    .getByRole('menuitem', { name: firstWorkspace, exact: true })
    .click();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: secondApp, exact: true }),
  ).toHaveCount(0);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: 'All workspaces', exact: true })
    .click();
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await nav.getByRole('link', { name: firstApp, exact: true }).hover();
  await expect(page.getByRole('tooltip')).toContainText(firstWorkspace);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await nav.getByRole('link', { name: secondApp, exact: true }).hover();
  await expect(page.getByRole('tooltip')).toContainText(secondWorkspace);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: firstWorkspace, exact: true })
    .click();
  await nav.getByRole('link', { name: firstApp, exact: true }).click();
  await expect(page).toHaveURL(firstAppUrl);
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toHaveAttribute('data-active', 'true');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Switch workspace' }),
  ).toHaveAttribute('title', firstWorkspace);
  await page.goBack();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await pageAction(page, 'Edit workspace');
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  await page.reload();
  await expect(page.getByLabel('Workspace name')).toHaveValue(firstWorkspace);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel('Workspace name')).toHaveValue(firstWorkspace);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/studio-workspace.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await expect(page.locator('[data-slot="workspace-heading"]')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Switch workspace' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Back to website', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Account menu' }),
  ).toBeVisible();
  await nav.getByRole('link', { name: firstApp, exact: true }).click();
  await expect(page).toHaveURL(firstAppUrl);
  await page.screenshot({
    path: 'test-results/studio-collapsed.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await expect(page.locator('[data-slot="workspace-heading"]')).toContainText(
    firstWorkspace,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: secondWorkspace, exact: true })
    .click();
  await expect(page).toHaveURL(secondWorkspaceUrl);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: secondApp, exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: secondApp, level: 1, exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: 'test-results/studio-mobile.png',
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('an invited person opens the link, creates an account and accepts', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `invited-${suffix}@example.test`;
  await register(page, `inviter-${suffix}@example.test`, 'Inviter');
  await createWorkspace(page, `Inviting ${suffix}`);
  const name = `Shared ${suffix}`;
  const applicationUrl = await createApplication(page, name);
  await page.goto(`${applicationUrl}?panel=sharing`);
  await page.getByLabel('Client email').fill(email);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Invitation sent. It expires in 48 hours.',
  );
  const link = await emailLink(
    page,
    email,
    'An application has been shared with you',
  );
  expect(new URL(link).pathname).toMatch(/^\/invitations\/[0-9a-f-]{36}$/);
  expect(new URL(link).hash).toBe('');
  await page.goto(link);
  await expect(page.getByText('a different email address')).toBeVisible();
  const context = await browser.newContext();
  const invited = await context.newPage();
  await invited.goto(link);
  await invited.getByRole('link', { name: 'Create account' }).click();
  await invited.getByRole('link', { name: 'Already have an account?' }).click();
  await invited.getByRole('link', { name: 'New here?' }).click();
  await invited.getByLabel('Your name').fill('Invited');
  await invited.getByLabel('Email address').fill(email);
  await invited.getByLabel('Password').fill('Local-test-password-123!');
  await invited
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await invited.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    invited.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await context.close();
});

test('dialogs become drawers on phones and keep their actions on screen', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `drawer-${suffix}@example.test`, 'Drawer owner');
  const workspaceUrl = new URL(
    await createWorkspace(page, `Drawers ${suffix}`),
    page.url(),
  ).pathname;
  const applicationUrl = await createApplication(page, `Phone ${suffix}`);
  await page.setViewportSize({ width: 390, height: 600 });

  for (const [path, action] of [
    ['/workspaces?editor=new', 'Cancel'],
    [`${workspaceUrl}?panel=create-application`, 'Save application'],
    [`${workspaceUrl}?panel=delete`, 'Delete workspace'],
    [`${applicationUrl}?panel=sharing`, 'Close sharing'],
    [
      applicationUrl.replace('/applications/', '/settings/applications/'),
      'Save application',
    ],
  ] as const) {
    await page.goto(path);
    const drawer = page.locator('[data-vaul-drawer]');
    await expect(drawer).toBeVisible();
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(
      drawer.getByRole('button', { name: action, exact: true }),
    ).toBeInViewport();
  }

  await page.screenshot({ path: 'test-results/studio-settings-drawer.png' });
  await page.goto(`${workspaceUrl}?panel=create-application`);
  await expect(page.locator('[data-vaul-drawer]')).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${workspaceUrl}?panel=create-application`);
  await expect(page.locator('[data-slot="dialog-content"]')).toBeVisible();
  await expect(page.locator('[data-vaul-drawer]')).toHaveCount(0);
});

test('application icons default to a monogram and can be uploaded and switched', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `icon-owner-${suffix}@example.test`, 'Icon owner');
  await createWorkspace(page, `Icons ${suffix}`);
  const applicationUrl = await createApplication(page, `Portal ${suffix}`);
  const applicationId = applicationUrl.split('/').at(-1);
  const endpoint = `/api/applications/${applicationId}/icon`;
  await page.goto(`/settings/applications/${applicationId}`);
  const monogram = page.getByRole('button', { name: 'Monogram', exact: true });
  const uploaded = page.getByRole('button', { name: 'Uploaded', exact: true });
  const siteIcon = page.getByRole('button', { name: 'Site icon', exact: true });
  await expect(siteIcon).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded).toBeDisabled();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG5kAAAAASUVORK5CYII=',
    'base64',
  );
  await page.getByLabel('Upload icon', { exact: true }).setInputFiles({
    name: 'icon.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(uploaded).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded.locator('img')).toBeVisible();
  await page.screenshot({ path: 'test-results/studio-application-icon.png' });
  const stored = await page.request.get(`${endpoint}?source=upload`);
  expect(stored.headers()['content-type']).toBe('image/png');
  expect(stored.headers()['x-content-type-options']).toBe('nosniff');
  await monogram.click();
  await expect(monogram).toHaveAttribute('aria-pressed', 'true');
  await page.goto(applicationUrl);
  await expect(
    page.locator(
      'main [data-slot="page-header"] [data-slot="avatar-fallback"]',
    ),
  ).toHaveText(`P${suffix[0]?.toUpperCase()}`);
  await page.goto(`/settings/applications/${applicationId}`);
  await uploaded.click();
  await expect(uploaded).toHaveAttribute('aria-pressed', 'true');
  const other = await browser.newPage();
  await register(other, `icon-other-${suffix}@example.test`, 'Other user');
  const origin = new URL(page.url()).origin;

  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const response = await other.request.fetch(endpoint, {
      method,
      headers: { origin },
      ...(method === 'PUT' ? { data: png } : {}),
    });
    expect(response.ok()).toBe(false);
  }

  const crossOrigin = await page.request.fetch(endpoint, {
    method: 'DELETE',
    headers: { origin: 'https://attacker.test' },
  });
  expect(crossOrigin.status()).toBe(403);
  const invalid = await page.request.put(endpoint, {
    headers: { origin },
    data: Buffer.from('<svg></svg>'),
  });
  expect(invalid.status()).toBe(400);
  await page
    .getByRole('button', { name: 'Remove uploaded icon', exact: true })
    .click();
  await expect(siteIcon).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded).toBeDisabled();
  await other.close();
});

test('workspace images persist privately, fall back to initials, and switcher menu items are links', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `image-owner-${suffix}@example.test`, 'Image owner');
  const name = `Gallery ${suffix}`;
  const workspaceUrl = await createWorkspace(page, name);
  const workspaceId = workspaceUrl.split('/').at(-1);
  const endpoint = `/api/workspaces/${workspaceId}/image`;
  const switcher = page.locator('button[aria-label="Switch workspace"]');
  const workspaceHeading = page.locator('[data-slot="workspace-heading"]');
  await expect(workspaceHeading).toHaveText(name);
  await expect(workspaceHeading.locator('[data-slot="avatar"]')).toHaveCount(0);
  await expect(switcher.locator('[data-slot="avatar-fallback"]')).toHaveText(
    'G',
  );
  await switcher.click();
  const menuItems = page.getByRole('menuitem');
  expect(await menuItems.count()).toBeGreaterThanOrEqual(4);
  expect(
    await menuItems.evaluateAll((items) =>
      items.every(
        (item) =>
          item.tagName === 'A' && item.getAttribute('href')?.startsWith('/'),
      ),
    ),
  ).toBe(true);
  await page
    .getByRole('menuitem', { name, exact: true })
    .click({ button: 'right' });
  const contextMenu = page.locator('[data-slot="context-menu-content"]');
  await expect(contextMenu).toBeVisible();
  await expect(
    contextMenu.getByRole('menuitem', { name: 'Open in new tab', exact: true }),
  ).toHaveAttribute('target', '_blank');
  await expect(
    contextMenu.getByRole('menuitem', {
      name: 'Workspace settings',
      exact: true,
    }),
  ).toHaveAttribute(
    'href',
    workspaceUrl.replace('/workspaces/', '/settings/workspaces/'),
  );
  await contextMenu
    .getByRole('menuitem', { name: 'Workspace settings', exact: true })
    .click();
  await expect(page.locator('[data-slot="dropdown-menu-content"]')).toHaveCount(
    0,
  );
  await expect(contextMenu).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG5kAAAAASUVORK5CYII=',
    'base64',
  );
  const firstUpload = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint &&
      response.request().method() === 'PUT',
  );
  await page.getByLabel('Workspace image', { exact: true }).setInputFiles({
    name: 'workspace.png',
    mimeType: 'image/png',
    buffer: png,
  });
  const saved = await firstUpload;
  expect(saved.status()).toBe(200);
  expect(saved.headers()['x-execution-id']).toMatch(/^[0-9a-f-]{36}$/);
  const image = switcher.locator('img');
  await expect(image).toBeVisible();
  const firstSource = await image.getAttribute('src');
  await page.reload();
  await expect(image).toBeVisible();
  const read = await page.request.get(endpoint);
  expect(read.status()).toBe(200);
  expect(read.headers()['content-type']).toBe('image/png');
  expect(read.headers()['cache-control']).toContain('private');
  expect(read.headers()['x-content-type-options']).toBe('nosniff');
  expect(await read.body()).toEqual(png);
  const nextUpload = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint &&
      response.request().method() === 'PUT',
  );
  await page.getByLabel('Workspace image', { exact: true }).setInputFiles({
    name: 'replacement.png',
    mimeType: 'image/png',
    buffer: png,
  });
  expect((await nextUpload).status()).toBe(200);
  await expect(image).not.toHaveAttribute('src', firstSource ?? '');
  await page.screenshot({
    path: 'test-results/studio-workspace-image.png',
    fullPage: true,
  });
  const context = await browser.newContext();
  const other = await context.newPage();
  await register(other, `image-other-${suffix}@example.test`, 'Other user');
  expect((await other.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await other.request.put(endpoint, {
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: png,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await other.request.delete(endpoint, {
        headers: { origin: 'http://localhost:3000' },
      })
    ).status(),
  ).toBe(403);
  await context.close();
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(endpoint)).status()).toBe(401);
  await anonymous.close();
  expect(await (await page.request.get(endpoint)).body()).toEqual(png);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: 'https://untrusted.example',
          'content-type': 'image/png',
        },
        data: png,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: '<svg onload="alert(1)"></svg>',
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: Buffer.alloc(1024 * 1024 + 1),
      })
    ).status(),
  ).toBe(413);
  const remove = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint &&
      response.request().method() === 'DELETE',
  );
  await page.getByRole('button', { name: 'Remove image', exact: true }).click();
  expect((await remove).status()).toBe(200);
  await expect(switcher.locator('[data-slot="avatar-fallback"]')).toHaveText(
    'G',
  );
  expect((await page.request.get(endpoint)).status()).toBe(404);
});

test('workspace CRUD supports renaming, cancellation and confirmed deletion through its context menu', async ({
  page,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `crud-${suffix}@example.test`, 'Workspace owner');
  const workspaceUrl = await createWorkspace(page, `Original ${suffix}`);
  const applicationUrl = await createApplication(
    page,
    `Delete application ${suffix}`,
  );
  await page.goto(
    workspaceUrl.replace('/workspaces/', '/settings/workspaces/'),
  );
  const name = `Renamed ${suffix}`;
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, level: 1, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name, exact: true })
    .click({ button: 'right' });
  await page
    .locator('[data-slot="context-menu-content"]')
    .getByRole('menuitem', { name: 'Delete workspace', exact: true })
    .click();
  await expect(page).toHaveURL(/panel=delete/);
  await expect(
    page.getByRole('button', { name: 'Delete workspace', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await pageAction(page, 'Edit workspace');
  await page
    .getByRole('link', { name: 'Delete workspace', exact: true })
    .click();
  await page.getByLabel('Type the workspace name to confirm').fill(name);
  await page
    .getByRole('button', { name: 'Delete workspace', exact: true })
    .click();
  await expect(page).toHaveURL('/workspaces');
  await expect(
    page.getByRole('link', { name: `Open ${name}`, exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(
    0,
  );
  await page.keyboard.press('Escape');
  await page.goto(workspaceUrl);
  await expect(
    page.getByRole('heading', { name: 'Workspace unavailable' }),
  ).toBeVisible();
  await page.goto(applicationUrl);
  await expect(
    page.getByRole('heading', { name: 'Application unavailable' }),
  ).toBeVisible();
});

test('loader data is rendered on the server, hydrates once, and is cleared between accounts', async ({
  page,
}) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `loader-owner-${suffix}@example.test`, 'Loader owner');
  const name = `Private workspace ${suffix}`;
  const workspaceUrl = await createWorkspace(page, name);
  const applicationName = `Loader application ${suffix}`;
  const applicationUrl = await createApplication(page, applicationName);
  const applicationResponse = await page.request.get('/applications');
  expect(await applicationResponse.text()).toContain(`>${applicationName}<`);
  const htmlResponse = await page.request.get(workspaceUrl);
  expect(htmlResponse.status()).toBe(200);
  expect(await htmlResponse.text()).toContain(`>${name}<`);
  expect(htmlResponse.headers()['cache-control']).toContain('private');
  expect(htmlResponse.headers()['cache-control']).toContain('no-store');
  const hydrationRequests: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      new URL(request.url()).pathname.includes('_serverFn')
    ) {
      hydrationRequests.push(request.url());
    }
  });
  await page.goto(workspaceUrl);
  await expect(
    page.getByRole('button', { name: 'Open TanStack Devtools' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
  expect(hydrationRequests).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await register(
    page,
    `loader-other-${suffix}@example.test`,
    'Another account',
  );
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(
    0,
  );
  await page.keyboard.press('Escape');
  await page.goto(workspaceUrl);
  await expect(
    page.getByRole('heading', { name: 'Workspace unavailable' }),
  ).toBeVisible();
  await page.goto(applicationUrl);
  await expect(
    page.getByRole('heading', { name: 'Application unavailable' }),
  ).toBeVisible();
});

test('cached navigation does not show loading states or wait for server requests', async ({
  page,
}) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `layout-cache-${suffix}@example.test`, 'Cache owner');
  const name = `Cached workspace ${suffix}`;
  await createWorkspace(page, name);
  await page
    .getByRole('link', { name: 'All applications', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Applications', exact: true, level: 1 }),
  ).toBeVisible();
  let requests = 0;
  await page.route('**/*_serverFn*', async (route) => {
    requests += 1;
    await route.abort();
  });
  await page.evaluate(() => {
    const observed = { loading: false };
    Object.assign(window, { navigationLoading: observed });
    new MutationObserver(() => {
      if (document.querySelector('[role="status"][aria-label^="Loading"]')) {
        observed.loading = true;
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page
    .getByRole('button', { name: 'Switch workspace', exact: true })
    .click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  await expect(
    page.getByRole('heading', { name, level: 1, exact: true }),
  ).toBeVisible();
  expect(requests).toBe(0);
  expect(
    await page.evaluate(() => Reflect.get(window, 'navigationLoading').loading),
  ).toBe(false);
  await page.unroute('**/*_serverFn*');
});

test('settings overlay persists across sections, deep-links resources and supports history and mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `settings-${suffix}@example.test`, 'Settings owner');
  const workspaceName = `Design studio ${suffix}`;
  await createWorkspace(page, workspaceName);
  const applicationName = `Client portal ${suffix}`;
  const applicationUrl = await createApplication(page, applicationName);
  await pageAction(page, 'Manage application');
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Application name')).toHaveValue(
    applicationName,
  );
  const actions = dialog.locator('[data-slot="settings-footer"]');
  await expect(
    actions.getByRole('button', { name: 'Save application', exact: true }),
  ).toBeVisible();
  const originalFooter = await actions.boundingBox();
  const dialogBounds = await dialog.boundingBox();
  expect(
    Math.abs(
      (originalFooter?.y ?? 0) +
        (originalFooter?.height ?? 0) -
        (dialogBounds?.y ?? 0) -
        (dialogBounds?.height ?? 0),
    ),
  ).toBeLessThan(2);
  await dialog.getByLabel('Application name').fill('   ');
  await actions
    .getByRole('button', { name: 'Save application', exact: true })
    .click();
  await expect(dialog.locator('[data-slot="field-error"]')).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Application name').fill(applicationName);

  const breadcrumbs = dialog.getByRole('navigation', {
    name: 'Settings breadcrumb',
  });
  await expect(breadcrumbs).toContainText(applicationName);
  await expect(
    dialog
      .getByRole('navigation', { name: 'Settings sections' })
      .getByRole('link', { name: /Applications/ }),
  ).toHaveAttribute('aria-current', 'page');
  const shell = await dialog.elementHandle();
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Workspaces/ })
    .click();
  await expect(page).toHaveURL(/\/settings\/workspaces/);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await dialog.getByLabel('Filter settings resources').fill('not-a-workspace');
  await expect(dialog.getByText('No workspaces found.')).toBeVisible();
  await expect(page).toHaveURL(/settingsQuery=not-a-workspace/);
  await dialog.getByLabel('Filter settings resources').fill('');
  await dialog.getByRole('link', { name: new RegExp(workspaceName) }).click();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  await expect(
    dialog
      .locator('[data-slot="settings-footer"]')
      .getByRole('button', { name: 'Save workspace', exact: true }),
  ).toBeVisible();
  await expect(breadcrumbs).toContainText(workspaceName);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await page.screenshot({
    path: 'test-results/studio-settings-workspace.png',
    fullPage: true,
  });
  await page.reload();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  await page.goBack();
  await expect(dialog.getByLabel('Filter settings resources')).toBeVisible();
  await page.goForward();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(breadcrumbs).toHaveCount(0);
  await expect(
    dialog.getByRole('heading', { name: workspaceName, exact: true }),
  ).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await expect(
    dialog
      .locator('[data-slot="settings-footer"]')
      .getByRole('button', { name: 'Save workspace', exact: true }),
  ).toBeInViewport();
  await page.screenshot({
    path: 'test-results/studio-settings-mobile.png',
    fullPage: true,
  });
  await dialog.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/workspaces$/);
  await dialog.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(dialog.getByText('Settings owner')).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0);
  await page.screenshot({ path: 'test-results/studio-settings-hub.png' });
  await dialog.getByRole('link', { name: 'Applications', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/applications$/);
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Applications/ })
    .click();
  await expect(
    dialog.getByRole('link', { name: new RegExp(applicationName) }),
  ).toBeVisible();
  await dialog.getByRole('link', { name: new RegExp(applicationName) }).click();
  await expect(page).toHaveURL(
    applicationUrl.replace('/applications/', '/settings/applications/'),
  );
  await expect(dialog.getByLabel('Application name')).toHaveValue(
    applicationName,
  );
  await page.screenshot({
    path: 'test-results/studio-settings-application.png',
    fullPage: true,
  });
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test('settings debounce server search, filter applications by workspace, and onboard inline', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(
    page,
    `settings-search-${suffix}@example.test`,
    'Search owner',
  );
  const firstWorkspace = `Studio alpha ${suffix}`;
  const firstPath = await createWorkspace(page, firstWorkspace);
  const firstApp = `Alpha portal ${suffix}`;
  await createApplication(page, firstApp);
  const secondWorkspace = `Studio beta ${suffix}`;
  const secondPath = await createWorkspace(page, secondWorkspace);
  const secondApp = `Beta portal ${suffix}`;
  await createApplication(page, secondApp);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(dialog.locator('[data-slot="breadcrumb"]')).toBeVisible();
  const newWorkspace = dialog.getByRole('link', {
    name: 'New workspace',
    exact: true,
  });
  await expect(newWorkspace).toBeVisible();
  expect(
    await newWorkspace.evaluate((element) =>
      Boolean(element.closest('[data-slot="settings-footer"]')),
    ),
  ).toBe(false);
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Applications/ })
    .click();
  await expect(
    dialog.getByRole('link', { name: new RegExp(firstApp) }),
  ).toBeVisible();
  await expect(
    dialog
      .getByRole('link', { name: new RegExp(firstApp) })
      .locator('[data-slot="avatar"]'),
  ).toHaveCount(2);
  const toolbarControls = [
    dialog.getByLabel('Filter settings resources'),
    dialog.getByRole('combobox', { name: 'Filter by workspace' }),
    dialog.getByRole('link', { name: 'New application', exact: true }),
  ];
  const measurements = await Promise.all(
    toolbarControls.map((control) =>
      control.evaluate((element) => {
        const styles = getComputedStyle(element);

        return {
          height: element.getBoundingClientRect().height,
          top: styles.paddingTop,
          bottom: styles.paddingBottom,
          right: styles.paddingRight,
        };
      }),
    ),
  );
  expect(
    measurements.every(
      (measurement) =>
        measurement.height === 40 &&
        measurement.top === '8px' &&
        measurement.bottom === '8px' &&
        measurement.right === '12px',
    ),
  ).toBe(true);
  await dialog.getByRole('combobox', { name: 'Filter by workspace' }).click();
  await expect(
    page
      .getByRole('option', { name: firstWorkspace, exact: true })
      .locator('[data-slot="avatar"]'),
  ).toBeVisible();
  await page.getByRole('option', { name: firstWorkspace, exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`workspace=${firstPath.split('/').at(-1)}`),
  );
  await expect(
    dialog.getByRole('link', { name: new RegExp(secondApp) }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    dialog.getByRole('combobox', { name: 'Filter by workspace' }),
  ).toContainText(firstWorkspace);
  await expect(
    dialog.getByRole('link', { name: new RegExp(firstApp) }),
  ).toBeVisible();
  const requests: string[] = [];
  page.on('request', (request) => {
    if (
      request.url().includes('_serverFn') &&
      decodeURIComponent(request.url()).includes('unlikely-match')
    ) {
      requests.push(request.url());
    }
  });
  const filter = dialog.getByLabel('Filter settings resources');
  await filter.pressSequentially('unlikely-match', { delay: 10 });
  expect(requests).toHaveLength(0);
  await expect(page).toHaveURL(/settingsQuery=unlikely-match/);
  await expect(dialog.getByText('No applications found.')).toBeVisible();
  expect(requests).toHaveLength(1);
  await filter.fill('');
  await expect(
    dialog.getByRole('link', { name: new RegExp(firstApp) }),
  ).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Filter by workspace' }).click();
  await page
    .getByRole('option', { name: secondWorkspace, exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`workspace=${secondPath.split('/').at(-1)}`),
  );
  await page.goBack();
  await expect(
    dialog.getByRole('combobox', { name: 'Filter by workspace' }),
  ).toContainText(firstWorkspace);
  await dialog
    .getByRole('link', { name: 'New application', exact: true })
    .click();
  await expect(page).toHaveURL('/settings/applications/new');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dialog.getByLabel('Application name')).toBeVisible();
  const newName = `Inline portal ${suffix}`;
  await dialog.getByLabel('Application name').fill(newName);
  await dialog
    .getByRole('button', { name: 'Save application', exact: true })
    .click();
  await expect(dialog.getByText('Choose a workspace.')).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Application workspace' }).click();
  await page
    .getByRole('option', { name: secondWorkspace, exact: true })
    .click();

  await dialog
    .getByRole('button', { name: 'Save application', exact: true })
    .click();
  await expect(
    dialog.getByRole('heading', { name: newName, exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/applications\/[0-9a-f-]+$/);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.screenshot({
    path: 'test-results/studio-settings-filtered.png',
    fullPage: true,
  });
});
