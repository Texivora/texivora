import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  emailLink,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('an invited person opens the link, creates an account and accepts', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `invited-${suffix}@example.test`;
  await createAccount(page, `inviter-${suffix}@example.test`, 'Inviter');
  const workspaceUrl = await createWorkspace(page, `Inviting ${suffix}`);
  const name = `Shared ${suffix}`;
  const applicationUrl = await createApplication(page, workspaceUrl, name);
  await page.goto(`${applicationUrl}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
  await page.getByRole('combobox', { name: 'Invitation role' }).click();
  await page.getByRole('option', { name: /^Viewer/ }).click();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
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
  await waitForHydration(page);
  await expect(page.getByText('a different email address')).toBeVisible();
  const context = await browser.newContext();
  const invited = await context.newPage();
  await invited.goto(link);
  await waitForHydration(invited);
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

test('a designer edits pages but not sharing, until the owner makes them a viewer', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `designer-${suffix}@example.test`;
  await createAccount(page, `roles-owner-${suffix}@example.test`, 'Owner');
  const workspaceUrl = await createWorkspace(page, `Roles ${suffix}`);
  const name = `Designed ${suffix}`;
  const pageUrl = await createApplication(page, workspaceUrl, name);
  const projectUrl = pageUrl.split('/apps/')[0]!;
  await page.goto(`${projectUrl}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
  await page.getByRole('combobox', { name: 'Invitation role' }).click();
  await page.getByRole('option', { name: /^Designer/ }).click();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
    'Invitation sent. It expires in 48 hours.',
  );
  await expect(page.getByText('Invitation pending · Designer')).toBeVisible();
  const link = await emailLink(
    page,
    email,
    'An application has been shared with you',
  );

  const context = await browser.newContext();
  const designer = await context.newPage();
  await createAccount(designer, email, 'Designer');
  await designer.goto(link);
  await waitForHydration(designer);
  await designer.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    designer.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();

  // A designer edits the page and can publish, but the project's actions,
  // sharing and parts stay with the owner.
  await designer.goto(pageUrl);
  await waitForHydration(designer);
  await expect(
    designer.getByRole('form', { name: 'Page editor', exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    designer.getByRole('button', { name: /^Publish/ }),
  ).toBeVisible();
  await expect(
    designer.getByRole('button', { name: 'Project actions', exact: true }),
  ).toHaveCount(0);
  await showProjectTools(designer);
  await expect(
    designer.getByRole('button', { name: 'Add to project' }),
  ).toHaveCount(0);

  // The owner makes a role that only publishes, and the designer loses the
  // editor with it.
  const workspaceId = workspaceUrl.split('/').at(-1);
  await page.goto(`/settings/workspaces/${workspaceId}`);
  await waitForHydration(page);
  await page.getByRole('button', { name: 'New role' }).click();
  await page.getByLabel('Name', { exact: true }).last().fill('Publisher');
  await page.getByRole('switch', { name: 'Publish the site' }).click();
  await page.getByRole('button', { name: 'Create role' }).click();
  await expect(
    page.getByRole('button', { name: 'Edit Publisher' }),
  ).toBeVisible();
  await page.goto(`${projectUrl}?panel=sharing`);
  await waitForHydration(page);
  await page.getByRole('combobox', { name: `Role of ${email}` }).click();
  await page.getByRole('option', { name: /^Publisher/ }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
    'Role changed.',
  );
  await designer.goto(pageUrl);
  await waitForHydration(designer);
  await expect(designer).not.toHaveURL(/\/pages\//);
  await page.getByRole('combobox', { name: `Role of ${email}` }).click();
  await page.getByRole('option', { name: /^Viewer/ }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
    'Role changed.',
  );
  const appUrl = pageUrl.split('/pages/')[0]!;
  await designer.goto(appUrl);
  await waitForHydration(designer);
  await expect(designer).not.toHaveURL(/\/apps\//);
  // A shared link to the site's own pages leads to the project too.
  await designer.goto(`${appUrl}/domains`);
  await waitForHydration(designer);
  await expect(designer).not.toHaveURL(/\/apps\//);
  await expect(
    designer.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await context.close();
});
