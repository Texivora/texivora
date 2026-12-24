import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  emailLink,
  pageAction,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('dedicated application routes enforce invitation scope, direct denial and revocation', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(page, `owner-${suffix}@example.test`, 'Test owner');
  const workspaceName = `Workspace ${suffix}`;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const firstName = `Application ${suffix}`;
  const firstUrl = await createApplication(page, workspaceUrl, firstName);
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('heading', { name: firstName, level: 1, exact: true }),
  ).toBeVisible();
  await pageAction(page, 'Manage project');
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  await expect(page.getByLabel('Project name')).toHaveValue(firstName);
  const updatedName = `Updated ${suffix}`;
  await page.getByLabel('Project name').fill(updatedName);
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(
    page.getByRole('heading', { name: updatedName, level: 1, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: workspaceName, exact: true })
    .click();
  const siblingName = `Sibling ${suffix}`;
  const siblingUrl = await createApplication(page, workspaceUrl, siblingName);
  await pageAction(page, 'Manage project');
  await expect(page).toHaveURL(/\/settings\/(workspaces|applications)\//);
  await expect(page.getByLabel('Project name')).toHaveValue(siblingName);
  const privateName = `Private sibling ${suffix}`;
  await page.getByLabel('Project name').fill(privateName);
  const mutationPromise = page.waitForRequest(
    (request) =>
      request.method() === 'POST' &&
      decodeURIComponent(request.postData() ?? '').includes(privateName),
  );
  await page.getByRole('button', { name: 'Save project' }).click();
  const ownerMutation = await mutationPromise;
  await expect(
    page.getByRole('heading', { name: privateName, level: 1, exact: true }),
  ).toBeVisible();
  const clientContext = await browser.newContext();
  const clientPage = await clientContext.newPage();
  const clientEmail = `client-${suffix}@example.test`;
  await createAccount(clientPage, clientEmail, 'Test client');
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: updatedName, exact: true })
    .click();
  await expect(page).toHaveURL(firstUrl);
  await expect(
    page.getByRole('heading', { name: updatedName, level: 1, exact: true }),
  ).toBeVisible();
  await pageAction(page, 'Share project');
  await expect(page).toHaveURL(/panel=sharing/);
  await expect(
    page.getByRole('dialog', { name: 'Share project', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'Share project', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'Share project', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Invite by email').fill(clientEmail);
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
  await waitForHydration(clientPage);
  await clientPage.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    clientPage.getByRole('heading', { name: updatedName, exact: true }),
  ).toBeVisible();
  await clientPage
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: updatedName, exact: true })
    .click();
  const firstProjectUrl = firstUrl.split('/apps/')[0]!;
  await expect(clientPage).toHaveURL(firstProjectUrl);
  await expect(
    clientPage.getByRole('link', { name: 'Manage project' }),
  ).toHaveCount(0);
  await expect(
    clientPage.getByRole('button', { name: 'Project actions', exact: true }),
  ).toHaveCount(0);
  await expect(
    clientPage.getByRole('button', { name: 'More actions' }),
  ).toHaveCount(0);
  // Viewers see the project's parts but cannot open its apps' editors; the
  // Backend opens its data, whose published items they may read.
  await showProjectTools(clientPage);
  const viewerParts = clientPage
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('navigation', { name: 'Parts' });
  await expect(viewerParts.getByText('Web app', { exact: true })).toBeVisible();
  await expect(
    viewerParts.getByRole('link', { name: 'Add collection', exact: true }),
  ).toHaveCount(0);
  await expect(
    viewerParts.getByRole('link', { name: 'Data', exact: true }),
  ).toBeVisible();
  // An app's address sends them back to the project, without a word about
  // the editor they cannot open.
  await clientPage.goto(firstUrl.split('/pages/')[0]!);
  await waitForHydration(clientPage);
  await expect(clientPage).not.toHaveURL(/\/apps\//);
  await clientPage.goto(firstUrl);
  await waitForHydration(clientPage);
  await expect(clientPage).not.toHaveURL(/\/apps\//);
  await clientPage.goto(
    firstProjectUrl.replace('/projects/', '/settings/applications/'),
  );
  await waitForHydration(clientPage);
  const clientSettings = clientPage.getByRole('dialog', {
    name: 'Settings',
    exact: true,
  });
  await expect(
    clientSettings.getByText(
      'You need workspace owner access to manage this project.',
    ),
  ).toBeVisible();
  await expect(clientSettings.getByLabel('Project name')).toHaveCount(0);
  await clientSettings
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Projects/ })
    .click();
  await expect(clientSettings.getByText('No projects found.')).toBeVisible();
  await clientPage.keyboard.press('Escape');

  await clientPage
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  const creation = clientPage.getByRole('dialog');
  await creation
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await expect(
    creation.getByRole('button', { name: workspaceName, exact: true }),
  ).toHaveCount(0);
  await expect(creation.locator('[data-workspace-id]')).toHaveCount(0);
  await expect(
    creation.getByRole('button', { name: 'New workspace', exact: true }),
  ).toBeVisible();
  await clientPage.keyboard.press('Escape');
  const denied = await clientPage.request.post(ownerMutation.url(), {
    headers: {
      'content-type':
        ownerMutation.headers()['content-type'] ?? 'application/json',
      origin: studioOrigin,
    },
    data: ownerMutation.postData(),
  });
  expect(await denied.text()).toContain(
    'You do not have access to this resource.',
  );
  await clientPage.goto(siblingUrl);
  await waitForHydration(clientPage);
  await expect(
    clientPage.getByRole('heading', { name: 'Project unavailable' }),
  ).toBeVisible();
  await expect(
    clientPage.getByRole('navigation', { name: 'Project navigation' }),
  ).not.toContainText(privateName);
  await clientPage.goto(workspaceUrl);
  await waitForHydration(clientPage);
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
  await waitForHydration(clientPage);
  await expect(
    clientPage.getByRole('heading', { name: 'Project unavailable' }),
  ).toBeVisible();
  await clientPage.goto(invitationLink);
  await waitForHydration(clientPage);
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
  await createAccount(page, `inviter-${suffix}@example.test`, 'Inviter');
  const workspaceUrl = await createWorkspace(page, `Inviting ${suffix}`);
  const name = `Shared ${suffix}`;
  const applicationUrl = await createApplication(page, workspaceUrl, name);
  await page.goto(`${applicationUrl}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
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
  await expect(page.getByRole('status')).toHaveText(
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
    designer.getByRole('link', { name: 'Add to project' }),
  ).toHaveCount(0);

  // The owner lowers the role, and the designer loses the editor.
  await page.reload();
  await waitForHydration(page);
  await page.getByRole('combobox', { name: `Role of ${email}` }).click();
  await page.getByRole('option', { name: /^Viewer/ }).click();
  await expect(page.getByRole('status')).toHaveText('Role changed.');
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

test("an editor writes items and links them to the project's pages", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `editor-${suffix}@example.test`;
  await createAccount(page, `content-owner-${suffix}@example.test`, 'Owner');
  const workspaceUrl = await createWorkspace(page, `Content ${suffix}`);
  const pageUrl = await createApplication(
    page,
    workspaceUrl,
    `Content ${suffix}`,
  );
  const projectUrl = pageUrl.split('/apps/')[0]!;

  // The owner starts a Team members collection, whose Profile is a link.
  await page.goto(`${projectUrl}/data?fields=new`);
  await waitForHydration(page);
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await dialog.getByRole('combobox', { name: 'Start from' }).click();
  await page.getByRole('option', { name: 'Team members' }).click();
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);

  await page.goto(`${projectUrl}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
  await page.getByRole('combobox', { name: 'Invitation role' }).click();
  await page.getByRole('option', { name: /^Editor/ }).click();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText('Invitation pending · Editor')).toBeVisible();
  const link = await emailLink(
    page,
    email,
    'An application has been shared with you',
  );

  const context = await browser.newContext();
  const editor = await context.newPage();
  await createAccount(editor, email, 'Editor');
  await editor.goto(link);
  await waitForHydration(editor);
  await editor.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    editor.getByRole('heading', { name: `Content ${suffix}`, level: 1 }),
  ).toBeVisible();

  // An editor sees live data only, though designers start with development
  // data.
  await editor.goto(`${projectUrl}/data`);
  await waitForHydration(editor);
  const members = editor.getByRole('region', { name: 'Team members' });
  await expect(members.getByText(/^No items yet/)).toBeVisible();
  await expect(
    editor.getByRole('button', { name: /^Data environment: / }),
  ).toHaveCount(0);

  // Queries are for designers, and an editor sees no sign of them, even when
  // the URL asks for the query dock.
  await editor.goto(`${projectUrl}/data?queryDock=open`);
  await waitForHydration(editor);
  await expect(members.getByText(/^No items yet/)).toBeVisible();
  await expect(
    editor.getByRole('region', { name: 'Query workbench' }),
  ).toHaveCount(0);
  await expect(editor.getByRole('button', { name: 'Query' })).toHaveCount(0);
  await expect(editor.getByText(/designers/)).toHaveCount(0);

  // An editor cannot open the page editor, but lists the project's pages to
  // link an item to one.
  await editor.goto(`${projectUrl}/data`);
  await waitForHydration(editor);
  await members.getByRole('link', { name: 'New item' }).click();
  let item = editor.getByRole('complementary', {
    name: 'New Team members item',
  });
  await item.getByLabel('Name (required)').fill('Ada');
  await item.getByRole('combobox', { name: 'Profile' }).click();
  await expect(editor.getByRole('option')).toHaveText([
    'None',
    'Web address',
    'Home',
  ]);
  // The Feedback button can cover the list's corner, so the keyboard picks.
  await editor.getByRole('option', { name: 'Home' }).focus();
  await editor.keyboard.press('Enter');
  await expect(item.getByRole('combobox', { name: 'Profile' })).toHaveText(
    'Home',
  );
  await item.getByRole('button', { name: 'Save', exact: true }).click();
  await editor
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  item = editor.getByRole('complementary', { name: 'Ada' });
  await expect(item.getByText('Draft', { exact: true })).toBeVisible();

  await editor.reload();
  await waitForHydration(editor);
  await expect(
    editor
      .getByRole('complementary', { name: 'Ada' })
      .getByRole('combobox', { name: 'Profile' }),
  ).toHaveText('Home');
  await context.close();
});
