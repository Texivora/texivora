import { expect, test, type Page } from '@playwright/test';

async function register(page: Page, email: string, name: string) {
  await page.goto('/login');
  await page.getByRole('link', { name: 'New here? Create an account' }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
}

async function emailLink(page: Page, email: string, subject: string) {
  async function findMessage() {
    const response = await page.request.get('http://127.0.0.1:8025/api/v1/messages');
    const data = await response.json();

    return data.messages.find(
      (message: { Subject: string; To: { Address: string }[] }) =>
        message.Subject === subject && message.To.some((recipient) => recipient.Address === email),
    );
  }

  await expect.poll(async () => Boolean(await findMessage())).toBe(true);
  const message = await findMessage();
  const response = await page.request.get(`http://127.0.0.1:8025/api/v1/message/${message.ID}`);
  const body = await response.json();
  const link = body.Text.match(/http:\/\/localhost:3000\/\S+/)?.[0];

  if (!link) {
    throw new Error('Email did not contain an application link.');
  }

  return link;
}

async function manageWorkspaces(page: Page) {
  await page.getByRole('combobox', { name: 'Switch workspace' }).click();
  await page.getByRole('option', { name: 'Manage workspaces…', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Workspaces', exact: true })).toBeVisible();
}

async function createWorkspace(page: Page, name: string) {
  await manageWorkspaces(page);
  await page.getByRole('link', { name: 'New workspace', exact: true }).click();
  await expect(page).toHaveURL(/editor=new/);
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();

  return new URL(page.url()).pathname;
}

async function createApplication(page: Page, name: string) {
  await page.getByRole('link', { name: 'Register application', exact: true }).click();
  await expect(page).toHaveURL(/panel=create-application/);
  await page.getByLabel('Application name').fill(name);
  await page.getByLabel('External URL').fill('https://example.com');
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();

  return new URL(page.url()).pathname;
}

test('dedicated application routes enforce invitation scope, direct denial and revocation', async ({ page, browser }) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, 'owner-' + suffix + '@example.test', 'Test owner');
  const workspaceName = 'Workspace ' + suffix;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const firstName = 'Application ' + suffix;
  const firstUrl = await createApplication(page, firstName);
  await page.reload();
  await expect(page.getByRole('heading', { name: firstName, level: 1, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Manage application', exact: true }).click();
  await expect(page).toHaveURL(/panel=edit/);
  await expect(page.getByLabel('Application name')).toHaveValue(firstName);
  const updatedName = 'Updated ' + suffix;
  await page.getByLabel('Application name').fill(updatedName);
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(page.getByRole('heading', { name: updatedName, level: 1, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to ' + workspaceName, exact: true }).click();
  const siblingName = 'Sibling ' + suffix;
  const siblingUrl = await createApplication(page, siblingName);
  await page.getByRole('link', { name: 'Manage application', exact: true }).click();
  await expect(page).toHaveURL(/panel=edit/);
  await expect(page.getByLabel('Application name')).toHaveValue(siblingName);
  const privateName = 'Private sibling ' + suffix;
  await page.getByLabel('Application name').fill(privateName);
  const mutationPromise = page.waitForRequest(
    (request) => request.method() === 'POST' && decodeURIComponent(request.postData() ?? '').includes(privateName),
  );
  await page.getByRole('button', { name: 'Save application' }).click();
  const ownerMutation = await mutationPromise;
  await expect(page.getByRole('heading', { name: privateName, level: 1, exact: true })).toBeVisible();
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  const clientEmail = 'client-' + suffix + '@example.test';
  await register(clientPage, clientEmail, 'Test client');
  await page.getByRole('navigation', { name: 'Application navigation' }).getByRole('link', { name: updatedName, exact: true }).click();
  await expect(page).toHaveURL(firstUrl);
  await expect(page.getByRole('heading', { name: updatedName, level: 1, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Share application', exact: true }).click();
  await expect(page).toHaveURL(/panel=sharing/);
  await page.getByLabel('Client email').fill(clientEmail);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('status')).toHaveText('Invitation sent. It expires in 48 hours.');
  const invitationLink = await emailLink(page, clientEmail, 'An application has been shared with you');
  await clientPage.goto(invitationLink);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(clientPage.getByRole('heading', { name: updatedName, exact: true })).toBeVisible();
  await clientPage
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: updatedName, exact: true })
    .click();
  await expect(clientPage).toHaveURL(firstUrl);
  await expect(clientPage.getByRole('link', { name: 'Manage application' })).toHaveCount(0);
  const denied = await clientPage.request.post(ownerMutation.url(), {
    headers: { 'content-type': ownerMutation.headers()['content-type'] ?? 'application/json', origin: 'http://localhost:3000' },
    data: ownerMutation.postData(),
  });
  expect(await denied.text()).toContain('You do not have access to this resource.');
  await clientPage.goto(siblingUrl);
  await expect(clientPage.getByRole('heading', { name: 'Application unavailable' })).toBeVisible();
  await expect(clientPage.getByRole('navigation', { name: 'Application navigation' })).not.toContainText(privateName);
  await clientPage.goto(workspaceUrl);
  await expect(clientPage.getByRole('heading', { name: 'Workspace unavailable' })).toBeVisible();
  await page.getByRole('button', { name: 'Refresh access', exact: true }).click();
  await page.getByRole('button', { name: 'Revoke access', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Access revoked.');
  await clientPage.goto(firstUrl);
  await expect(clientPage.getByRole('heading', { name: 'Application unavailable' })).toBeVisible();
  await clientPage.goto(invitationLink);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(clientPage.getByRole('alert')).toContainText('already used');
  await clientContext.close();
  await page.getByRole('button', { name: 'Close sharing' }).click();
  await page.screenshot({ path: 'test-results/studio-application.png', fullPage: true });
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
test('login and signup have dedicated routes in the same auth shell', async ({ page }) => {
  await page.goto('/signup');
  await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible();
  await expect(page.getByLabel('Your name')).toBeEnabled();
  await page.screenshot({ path: 'test-results/signup.png', fullPage: true });
  const shell = await page.locator('main').elementHandle();
  await page.getByRole('link', { name: 'Already have an account? Sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await expect(page.getByLabel('Your name')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/login-mobile.png', fullPage: true });
});

test('the public homepage is separate from the protected Studio', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Your applications. One connected workspace.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create your workspace' })).toHaveAttribute('href', '/signup');
  await page.screenshot({ path: 'test-results/landing.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/landing-mobile.png', fullPage: true });
  await page.getByRole('navigation', { name: 'Account navigation' }).getByRole('link', { name: 'Open Studio' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
});

test('sidebar lists only the selected workspace applications and preserves the Studio shell', async ({ page }) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, 'sidebar-' + suffix + '@example.test', 'Workspace owner');
  const firstWorkspace = 'First ' + suffix;
  const firstWorkspaceUrl = await createWorkspace(page, firstWorkspace);
  const firstApp = 'First application ' + suffix;
  const firstAppUrl = await createApplication(page, firstApp);
  const secondWorkspace = 'Second ' + suffix;
  const secondWorkspaceUrl = await createWorkspace(page, secondWorkspace);
  const secondApp = 'Second application ' + suffix;
  await createApplication(page, secondApp);
  const nav = page.getByRole('navigation', { name: 'Application navigation' });
  await expect(nav.getByRole('link', { name: secondApp, exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: firstApp, exact: true })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Applications', exact: true })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Workspaces', exact: true })).toHaveCount(0);
  await expect(page.locator('[data-slot="sidebar-header"] img')).toHaveCount(0);
  const shell = await page.locator('[data-slot="sidebar-header"]').elementHandle();
  await page.getByRole('combobox', { name: 'Switch workspace' }).click();
  await page.getByRole('option', { name: firstWorkspace, exact: true }).click();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await expect(nav.getByRole('link', { name: firstApp, exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: secondApp, exact: true })).toHaveCount(0);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await nav.getByRole('link', { name: firstApp, exact: true }).click();
  await expect(page).toHaveURL(firstAppUrl);
  await expect(nav.getByRole('link', { name: firstApp, exact: true })).toHaveAttribute('data-active', 'true');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Switch workspace' })).toContainText(firstWorkspace);
  await page.goBack();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await page.getByRole('link', { name: 'Edit workspace', exact: true }).click();
  await expect(page).toHaveURL(/panel=edit/);
  await page.reload();
  await expect(page.getByLabel('Workspace name')).toHaveValue(firstWorkspace);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel('Workspace name')).toHaveValue(firstWorkspace);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Edit workspace', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/studio-workspace.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('combobox', { name: 'Switch workspace' }).click();
  await page.getByRole('option', { name: secondWorkspace, exact: true }).click();
  await expect(page).toHaveURL(secondWorkspaceUrl);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('navigation', { name: 'Application navigation' }).getByRole('link', { name: secondApp, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: secondApp, level: 1, exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/studio-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
