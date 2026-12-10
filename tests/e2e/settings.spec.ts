import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  pageAction,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('settings overlay persists across sections, deep-links resources and supports history and mobile @polish', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `settings-${suffix}@example.test`,
    'Settings owner',
  );
  const workspaceName = `Design studio ${suffix}`;
  const workspaceUrl = await createWorkspace(page, workspaceName);
  const applicationName = `Client portal ${suffix}`;
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    applicationName,
  );
  await showProjectTools(page);
  const projectTools = await page
    .getByRole('complementary', { name: 'Project tools' })
    .elementHandle();
  await pageAction(page, 'Manage project');
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Project name')).toHaveValue(applicationName);
  await expect
    .poll(() =>
      dialog.getByLabel('Project name').evaluate((input) => {
        const row = input.closest('[data-slot=settings-row]');
        const content = row?.querySelector('[data-slot=field-content]');

        return (
          !!content &&
          input.getBoundingClientRect().left >=
            content.getBoundingClientRect().right
        );
      }),
    )
    .toBe(true);
  await dialog.screenshot({
    path: testInfo.outputPath('project-settings.png'),
  });
  expect(await projectTools?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect(
    dialog.getByRole('combobox', { name: 'Project type' }),
  ).toContainText('Application');
  await expect(
    dialog.getByRole('heading', { name: 'Sharing and access' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Send invitation' }),
  ).toBeVisible();
  const actions = dialog.locator('[data-slot="settings-footer"]');
  await expect(
    actions.getByRole('button', { name: 'Save project', exact: true }),
  ).toBeVisible();
  await dialog.getByLabel('Project name').fill('   ');
  await actions
    .getByRole('button', { name: 'Save project', exact: true })
    .click();
  await expect(dialog.locator('[data-slot="field-error"]')).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Project name').fill(applicationName);

  const breadcrumbs = dialog.getByRole('navigation', {
    name: 'Settings breadcrumb',
  });
  await expect(breadcrumbs).toContainText(applicationName);
  await expect(
    dialog
      .getByRole('navigation', { name: 'Settings sections' })
      .getByRole('link', { name: /Projects/ }),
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
  await expect(dialog.locator('[data-slot=settings-group]')).toHaveCount(4);
  await dialog.screenshot({
    path: testInfo.outputPath('workspace-settings.png'),
  });
  await expect(
    dialog
      .locator('[data-slot="settings-footer"]')
      .getByRole('button', { name: 'Save workspace', exact: true }),
  ).toBeVisible();
  await expect(breadcrumbs).toContainText(workspaceName);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  expect(await projectTools?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await page.reload();
  await waitForHydration(page);
  await expect(dialog.getByLabel('Workspace name')).toBeEnabled();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  const reloadedTools = await page
    .getByRole('complementary', { name: 'Project tools', includeHidden: true })
    .elementHandle();
  await page.goBack();
  await expect(dialog.getByLabel('Filter settings resources')).toBeVisible();
  await page.goForward();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(breadcrumbs).toHaveCount(0);
  await expect
    .poll(() =>
      dialog.getByLabel('Workspace name').evaluate((input) => {
        const content = input
          .closest('[data-slot=settings-row]')
          ?.querySelector('[data-slot=field-content]');

        return (
          !!content &&
          input.getBoundingClientRect().top >=
            content.getBoundingClientRect().bottom
        );
      }),
    )
    .toBe(true);
  await dialog.screenshot({
    path: testInfo.outputPath('workspace-settings-mobile.png'),
  });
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
  await expect(page).toHaveURL(/\/settings\/workspaces(?:\?.*)?$/);
  await dialog.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/settings(?:\?.*)?$/);
  await expect(dialog.getByText('Settings owner')).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0);
  await dialog.getByRole('link', { name: 'Projects', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/applications(?:\?.*)?$/);
  await dialog.getByRole('button', { name: 'Close settings' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).pathname).toBe(applicationUrl);
  expect(await reloadedTools?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: /Projects/ })
    .click();
  await expect(
    dialog.getByRole('link', { name: new RegExp(applicationName) }),
  ).toBeVisible();
  await dialog.getByRole('link', { name: new RegExp(applicationName) }).click();
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe(`/settings/applications/${applicationUrl.split('/').at(-1)}`);
  await expect(dialog.getByLabel('Project name')).toHaveValue(applicationName);
  await dialog.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'CMS', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(1);
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Change to CMS', exact: true })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Project type' }),
  ).toContainText('CMS');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toContainText('Collections');
  await expect(dialog).toHaveCount(0);
  await page.goto(workspaceUrl);
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Edit workspace', exact: true }).click();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(workspaceName);
  await expect(dialog.getByLabel('Workspace name')).toBeEnabled();
  const workspacePage = await page
    .getByRole('heading', {
      name: workspaceName,
      exact: true,
      level: 1,
      includeHidden: true,
    })
    .elementHandle();
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe(`/settings/workspaces/${workspaceUrl.split('/').at(-1)}`);
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: 'Projects', exact: true })
    .click();
  await dialog.getByRole('link', { name: new RegExp(applicationName) }).click();
  await dialog.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'Static site', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page).toHaveURL(/confirmType=static-site/);
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Keep CMS', exact: true })
    .click();
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('link', { name: 'Appearance', exact: true })
    .click();
  expect(await workspacePage?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page).toHaveURL(workspaceUrl);

  for (const path of ['/projects', '/workspaces']) {
    await page.goto(path);
    await waitForHydration(page);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => new URL(page.url()).pathname.replace(/\/$/, ''))
      .toBe('/settings');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page).toHaveURL(path);
    // List routes reconstruct the same resource view underneath settings.
    await expect(page.locator('main [data-slot="page-header"]')).toBeVisible();
  }
});

test('settings debounce server search, filter applications by workspace, and onboard inline @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `settings-search-${suffix}@example.test`,
    'Search owner',
  );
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
    .getByRole('link', { name: /Projects/ })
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
  await expect(dialog.getByText('No projects found.')).toBeVisible();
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
    .getByRole('link', { name: 'Connect existing site', exact: true })
    .click();
  await expect(page).toHaveURL(/\/settings\/applications\/new$/);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dialog.getByLabel('Project name')).toBeVisible();
  const newName = `Inline portal ${suffix}`;
  await dialog.getByLabel('Project name').fill(newName);
  await dialog
    .getByRole('button', { name: 'Save project', exact: true })
    .click();
  await expect(dialog.getByText('Choose a workspace.')).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Project workspace' }).click();
  await page
    .getByRole('option', { name: secondWorkspace, exact: true })
    .click();

  await dialog
    .getByRole('button', { name: 'Save project', exact: true })
    .click();
  await expect(
    dialog
      .getByRole('navigation', { name: 'Settings breadcrumb' })
      .getByText(newName, { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/applications\/[0-9a-f-]+$/);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('workspace settings list scoped projects and retain workspace back navigation @polish', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `workspace-settings-${crypto.randomUUID()}@example.test`,
    'Workspace settings owner',
  );
  const firstWorkspace = await createWorkspace(page, 'First workspace');
  const firstProject = await createApplication(
    page,
    firstWorkspace,
    'First project',
  );
  const secondWorkspace = await createWorkspace(page, 'Second workspace');
  const secondProject = await createApplication(
    page,
    secondWorkspace,
    'Second project',
  );
  const workspaceId = firstWorkspace.split('/').at(-1)!;
  const projectId = firstProject.split('/')[2]!;
  const otherProjectId = secondProject.split('/')[2]!;
  const workspaceSettings = `/settings/workspaces/${workspaceId}`;
  await page.goto(workspaceSettings);
  await waitForHydration(page);
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  const projects = dialog.getByRole('region', {
    name: 'Projects',
    exact: true,
  });
  const row = projects.getByRole('link', {
    name: 'First project',
    exact: true,
  });
  await expect(row.locator('[data-icon-shape]')).toBeVisible();
  await expect(
    projects.getByRole('link', { name: 'Second project', exact: true }),
  ).toHaveCount(0);
  const bounds = await row.boundingBox();
  const chevron = await row.locator('svg').boundingBox();
  expect(
    Math.abs(bounds!.x + bounds!.width - chevron!.x - chevron!.width - 16),
  ).toBeLessThan(2);
  await row.click();
  await expect(dialog.getByLabel('Project name')).toHaveValue('First project');
  await expect(page).toHaveURL(
    new RegExp(
      `/settings/applications/${projectId}\\?fromWorkspace=${workspaceId}$`,
    ),
  );
  const breadcrumbs = dialog.getByRole('navigation', {
    name: 'Settings breadcrumb',
  });
  await expect(
    dialog
      .getByRole('navigation', { name: 'Settings sections' })
      .getByRole('link', { name: 'Projects', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(breadcrumbs).toContainText('First project');
  await page.reload();
  await waitForHydration(page);
  await expect(dialog.getByLabel('Project name')).toHaveValue('First project');
  await page.goBack();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(
    'First workspace',
  );
  await row.click();
  await dialog
    .getByRole('link', { name: 'Back to workspace settings', exact: true })
    .click();
  await expect(page).toHaveURL(workspaceSettings);
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(
    'First workspace',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await row.click();
  await expect(dialog.getByLabel('Project name')).toHaveValue('First project');
  await dialog
    .getByRole('link', { name: 'Back to workspace settings', exact: true })
    .click();
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(
    'First workspace',
  );
  await page.screenshot({
    path: testInfo.outputPath('workspace-project-list-mobile.png'),
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(
    `/settings/applications/${otherProjectId}?fromWorkspace=${workspaceId}`,
  );
  await waitForHydration(page);
  await expect(dialog.getByLabel('Project name')).toHaveValue('Second project');
  await expect(
    dialog.getByRole('link', {
      name: 'Back to workspace settings',
      exact: true,
    }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/');
  await page.goto(`${firstProject}/settings/workspaces/${workspaceId}`);
  await waitForHydration(page);
  await expect(page).toHaveURL(workspaceSettings);
  await expect(dialog.getByLabel('Workspace name')).toHaveValue(
    'First workspace',
  );
});
