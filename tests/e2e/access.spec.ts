import { expect, type Page, test } from '@playwright/test';
import {
  createApplication,
  createWorkspace,
  pageAction,
  signUp,
  waitForHydration,
} from './helpers';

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

test('dedicated application routes enforce invitation scope, direct denial and revocation', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUp(page, `owner-${suffix}@example.test`, 'Test owner');
  const workspaceName = `Workspace ${suffix}`;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const firstName = `Application ${suffix}`;
  const firstUrl = await createApplication(page, workspaceUrl, firstName);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: firstName, level: 1, exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Plugins', exact: true }).click();
  await page.getByRole('link', { name: 'Review Notes' }).click();
  await waitForHydration(page);
  await page
    .getByRole('button', { name: 'Install Notes', exact: true })
    .click();
  await page.getByRole('link', { name: 'Open Notes' }).click();
  await expect(
    page.getByRole('heading', { name: 'Notes', exact: true }),
  ).toBeVisible();
  const notesUrl = page.url();
  await page.goto(firstUrl);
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
  const siblingUrl = await createApplication(page, workspaceUrl, siblingName);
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
  await signUp(clientPage, clientEmail, 'Test client');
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
  await clientPage.goto(`${firstUrl}/plugins`);
  await expect(
    clientPage.getByRole('heading', { name: 'Built-in plugins' }),
  ).toHaveCount(0);
  await clientPage.getByRole('link', { name: 'Open Notes' }).click();
  await expect(
    clientPage.getByText('Read only', { exact: true }),
  ).toBeVisible();
  await expect(clientPage.getByRole('form', { name: 'New note' })).toHaveCount(
    0,
  );
  await expect(
    clientPage.getByRole('button', { name: 'Create note' }),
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
  await clientPage.goto(notesUrl);
  await expect(
    clientPage.getByRole('heading', { name: 'Plugin unavailable' }),
  ).toBeVisible();
  await clientPage.goto(invitationLink);
  await expect(clientPage.getByRole('alert')).toContainText('already used');
  await expect(
    clientPage.getByRole('button', { name: 'Accept invitation' }),
  ).toHaveCount(0);
  await clientContext.close();
  await page.getByRole('button', { name: 'Close sharing' }).click();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('an invited person opens the link, creates an account and accepts', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `invited-${suffix}@example.test`;
  await signUp(page, `inviter-${suffix}@example.test`, 'Inviter');
  const workspaceUrl = await createWorkspace(page, `Inviting ${suffix}`);
  const name = `Shared ${suffix}`;
  const applicationUrl = await createApplication(page, workspaceUrl, name);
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
