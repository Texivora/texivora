import { expect, test } from '@playwright/test';
import {
  createApplication,
  createWorkspace,
  pageAction,
  signUp,
} from './helpers';

test('settings overlay persists across sections, deep-links resources and supports history and mobile', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUp(page, `settings-${suffix}@example.test`, 'Settings owner');
  const workspaceName = `Design studio ${suffix}`;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const applicationName = `Client portal ${suffix}`;
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    applicationName,
  );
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
  await dialog.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/workspaces$/);
  await dialog.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(dialog.getByText('Settings owner')).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0);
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
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test('settings debounce server search, filter applications by workspace, and onboard inline', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUp(page, `settings-search-${suffix}@example.test`, 'Search owner');
  const firstWorkspace = `Studio alpha ${suffix}`;
  const firstPath = await createWorkspace(page, firstWorkspace);
  const firstApp = `Alpha portal ${suffix}`;
  await createApplication(page, firstPath, firstApp);
  const secondWorkspace = `Studio beta ${suffix}`;
  const secondPath = await createWorkspace(page, secondWorkspace);
  const secondApp = `Beta portal ${suffix}`;
  await createApplication(page, secondPath, secondApp);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(dialog.locator('[data-slot="breadcrumb"]')).toBeVisible();
  const newWorkspace = dialog.getByRole('link', {
    name: 'New workspace',
    exact: true,
  });
  await expect(newWorkspace).toBeVisible();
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
});
