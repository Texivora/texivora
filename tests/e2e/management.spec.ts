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

test('owner management, application-only invitation, direct denial and revocation', async ({ page, browser }) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `owner-${suffix}@example.test`, 'Test owner');
  await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
  await page.getByRole('button', { name: 'New workspace', exact: true }).click();
  await page.getByLabel('Workspace name').fill(`Workspace ${suffix}`);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(page.getByRole('heading', { name: `Workspace ${suffix}` })).toBeVisible();
  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  await page.getByRole('button', { name: 'Register application', exact: true }).first().click();
  await expect(page).toHaveURL(/editor=new/);
  await expect(page.getByRole('heading', { name: 'Register application', exact: true })).toBeVisible();
  await page.getByLabel('Application name').fill(`Application ${suffix}`);
  await page.getByLabel('External URL').fill('https://example.com');
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(page.getByRole('heading', { name: `Application ${suffix}` })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: `Application ${suffix}` })).toBeVisible();
  await page.getByRole('button', { name: 'Manage application' }).click();
  await expect(page.getByRole('heading', { name: 'Edit application', exact: true })).toBeVisible();
  await page.getByLabel('Application name').fill(`Updated ${suffix}`);
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(page.getByRole('heading', { name: `Updated ${suffix}` })).toBeVisible();

  await page.getByRole('button', { name: 'Register application', exact: true }).click();
  await expect(page).toHaveURL(/editor=new/);
  await expect(page.getByRole('heading', { name: 'Register application', exact: true })).toBeVisible();
  await page.getByLabel('Application name').fill(`Sibling ${suffix}`);
  await page.getByRole('button', { name: 'Save application' }).click();
  const siblingCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: `Sibling ${suffix}` }) });
  await expect(siblingCard).toBeVisible();
  await siblingCard.getByRole('button', { name: 'Manage application' }).click();
  await expect(page.getByRole('heading', { name: 'Edit application', exact: true })).toBeVisible();
  await page.getByLabel('Application name').fill(`Private sibling ${suffix}`);
  const mutationPromise = page.waitForRequest(
    (request) => request.method() === 'POST' && decodeURIComponent(request.postData() ?? '').includes(`Private sibling ${suffix}`),
  );
  await page.getByRole('button', { name: 'Save application' }).click();
  const ownerMutation = await mutationPromise;
  await expect(page.getByRole('heading', { name: `Private sibling ${suffix}` })).toBeVisible();

  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  const clientEmail = `client-${suffix}@example.test`;
  await register(clientPage, clientEmail, 'Test client');
  const sharedCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: `Updated ${suffix}` }) });
  await sharedCard.getByRole('button', { name: 'Share application' }).click();
  await page.getByLabel('Client email').fill(clientEmail);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('status')).toHaveText('Invitation sent. It expires in 48 hours.');
  const invitationLink = await emailLink(page, clientEmail, 'An application has been shared with you');
  await clientPage.goto(invitationLink);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(clientPage.getByRole('heading', { name: `Updated ${suffix}` })).toBeVisible();
  await expect(clientPage.getByRole('heading', { name: `Private sibling ${suffix}` })).toHaveCount(0);
  await expect(clientPage.getByRole('button', { name: 'Manage application' })).toHaveCount(0);

  const denied = await clientPage.request.post(ownerMutation.url(), {
    headers: { 'content-type': ownerMutation.headers()['content-type'] ?? 'application/json', origin: 'http://localhost:3000' },
    data: ownerMutation.postData(),
  });
  expect(await denied.text()).toContain('You do not have access to this resource.');
  await clientPage.getByRole('link', { name: 'Workspaces', exact: true }).click();
  await expect(clientPage.getByRole('heading', { name: `Workspace ${suffix}` })).toHaveCount(0);

  await page.getByRole('button', { name: 'Refresh access', exact: true }).click();
  await page.getByRole('button', { name: 'Revoke access', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Access revoked.');
  await clientPage.goto('/studio');
  await expect(clientPage.getByRole('heading', { name: 'Your next project starts here' })).toBeVisible();
  await expect(clientPage.getByRole('heading', { name: `Updated ${suffix}` })).toHaveCount(0);
  await clientPage.goto(invitationLink);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(clientPage.getByRole('alert')).toContainText('already used');
  await clientContext.close();
  await page.getByRole('button', { name: 'Close sharing' }).click();
  await page.screenshot({ path: 'test-results/studio-owner.png', fullPage: true });

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill(`owner-${suffix}@example.test`);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Workspaces', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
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

test('sidebar workspace selection filters applications and survives navigation and refresh', async ({ page }) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `switcher-${suffix}@example.test`, 'Workspace owner');

  for (const name of ['First', 'Second']) {
    await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
    await page.getByRole('button', { name: 'New workspace', exact: true }).click();
    await page.getByLabel('Workspace name').fill(`${name} ${suffix}`);
    await page.getByRole('button', { name: 'Save workspace' }).click();
    await expect(page.getByRole('heading', { name: `${name} ${suffix}` })).toBeVisible();
    await page.getByRole('combobox', { name: 'Switch workspace' }).click();
    await page.getByRole('option', { name: `${name} ${suffix}`, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Register application', exact: true }).first().click();
    await expect(page.getByRole('combobox', { name: 'Workspace', exact: true })).toContainText(`${name} ${suffix}`);
    await page.getByLabel('Application name').fill(`${name} application ${suffix}`);
    await page.getByRole('button', { name: 'Save application' }).click();
    await expect(page.getByRole('heading', { name: `${name} application ${suffix}` })).toBeVisible();
  }

  await expect(page.getByRole('heading', { name: `First application ${suffix}` })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Switch workspace' })).toContainText(`Second ${suffix}`);
  await expect(page.getByRole('heading', { name: `Second application ${suffix}` })).toBeVisible();
  await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  await expect(page.getByRole('heading', { name: `First application ${suffix}` })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Switch workspace' }).click();
  await page.getByRole('option', { name: 'All applications', exact: true }).click();
  await expect(page.getByRole('heading', { name: `First application ${suffix}` })).toBeVisible();
  await expect(page.getByRole('heading', { name: `Second application ${suffix}` })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('combobox', { name: 'Switch workspace' }).click();
  await page.getByRole('option', { name: `First ${suffix}`, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: `Second application ${suffix}` })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: `First application ${suffix}` })).toBeVisible();
});

test('URL search restores editors and sharing with refresh and browser history', async ({ page }) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await register(page, `url-state-${suffix}@example.test`, 'URL state owner');
  await page.getByRole('link', { name: 'Workspaces', exact: true }).click();
  await page.getByRole('button', { name: 'New workspace', exact: true }).click();
  await expect(page).toHaveURL(/editor=new/);
  await page.reload();
  await page.getByLabel('Workspace name').fill(`URL workspace ${suffix}`);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(page.getByRole('region', { name: 'Create workspace' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit workspace', exact: true }).click();
  await page.reload();
  await expect(page.getByLabel('Workspace name')).toHaveValue(`URL workspace ${suffix}`);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel('Workspace name')).toHaveValue(`URL workspace ${suffix}`);
  await page.goForward();
  await expect(page.getByLabel('Workspace name')).toHaveCount(0);
  await page.getByRole('link', { name: 'Applications', exact: true }).click();
  await page.getByRole('button', { name: 'Register application', exact: true }).first().click();
  await expect(page).toHaveURL(/editor=new/);
  await page.reload();
  await page.getByLabel('Application name').fill(`URL application ${suffix}`);
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(page.getByRole('region', { name: 'Application details' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Manage application' }).click();
  await page.reload();
  await expect(page.getByLabel('Application name')).toHaveValue(`URL application ${suffix}`);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Share application' }).click();
  await expect(page).toHaveURL(/share=/);
  const sharingUrl = page.url();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Application sharing' })).toBeVisible();
  await page.getByRole('button', { name: 'Close sharing' }).click();
  await page.goBack();
  await expect(page.getByRole('region', { name: 'Application sharing' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('region', { name: 'Application sharing' })).toHaveCount(0);
  await page.goto('/studio?editor=unavailable&share=unavailable');
  await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Application details' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Application sharing' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await register(page, `url-state-client-${suffix}@example.test`, 'Other user');
  await page.goto(sharingUrl);
  await expect(page.getByRole('heading', { name: 'Applications', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Application sharing' })).toHaveCount(0);
});
