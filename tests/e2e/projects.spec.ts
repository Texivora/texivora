import { expect, test } from '@playwright/test';
import {
  createAccount,
  createWorkspace,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('project creation preserves drafts across starting points and changes profiles without changing identity', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = `Project ${suffix}`;
  await createAccount(page, `projects-${suffix}@example.test`, 'Project owner');
  const workspace = await createWorkspace(page, `Builder ${suffix}`);
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await expect(
    dialog.getByRole('heading', { name: 'Choose a workspace' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: `Builder ${suffix}`, exact: true })
    .click();
  await expect(
    dialog.locator('[data-slot="dialog-footer"] button'),
  ).toHaveCount(2);
  await expect(
    dialog.getByRole('button', { name: 'Back to workspaces' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Back', exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCSS('cursor', 'pointer');
  await dialog.getByLabel('Project name').fill(name);
  await dialog.getByRole('button', { name: 'Back to workspaces' }).click();
  await dialog.getByRole('button', { name: 'Back to starting points' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await expect(
    dialog.getByRole('heading', { name: 'Choose a workspace' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: `Builder ${suffix}`, exact: true })
    .click();
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await dialog.screenshot({
    path: testInfo.outputPath('project-creation.png'),
  });
  await dialog.getByRole('combobox', { name: 'Starting point' }).click();
  await page.getByRole('option', { name: 'Website', exact: true }).click();
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await expect(page).toHaveURL(/start=website/);
  await page.goBack();
  await expect(
    dialog.getByRole('combobox', { name: 'Starting point' }),
  ).toContainText('Web app with backend');
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const projectUrl = new URL(page.url()).pathname;
  await showProjectTools(page);
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toContainText('Pages');
  await expect(
    page.getByRole('button', { name: 'Toggle Sidebar' }),
  ).toHaveCount(0);
  await expect(
    page.locator('[data-slot="page-header"]').getByRole('heading'),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole('complementary', { name: 'Project tools' })
      .getByRole('heading', { name }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const rail = document.querySelector('[data-slot="sidebar"]');
        const sidebar = document.querySelector('[aria-label="Project tools"]');
        const tabs = document.querySelector('[aria-label="Studio tabs"]');
        const header = document.querySelector('main [data-slot="page-header"]');

        if (!rail || !sidebar || !header || !tabs) {
          return false;
        }

        const railBounds = rail.getBoundingClientRect();
        const sidebarBounds = sidebar.getBoundingClientRect();
        const headerBounds = header.getBoundingClientRect();

        return (
          getComputedStyle(rail).position === 'fixed' &&
          railBounds.top === 0 &&
          railBounds.left === 0 &&
          Math.round(railBounds.height) === window.innerHeight &&
          rail.scrollWidth <= rail.clientWidth &&
          // The project sidebar runs the full height; the header sits beside it.
          sidebarBounds.top === 0 &&
          Math.round(sidebarBounds.height) === window.innerHeight &&
          sidebarBounds.left === railBounds.right &&
          headerBounds.left === sidebarBounds.right &&
          headerBounds.top === 0
        );
      }),
    )
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('project-shell.png') });
  // The starting point's parts are listed in the project tools.
  const tools = page.getByRole('complementary', { name: 'Project tools' });
  await expect(
    tools.getByRole('navigation', { name: 'Parts', exact: true }),
  ).toContainText('Backend');
  // The parts list says what the project holds, so no summary repeats it.
  await expect(tools).not.toContainText('Web app + Backend');
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toContainText('Endpoints');
  await expect.poll(() => new URL(page.url()).pathname).toBe(projectUrl);
  const projectBase = projectUrl.split('/apps/')[0]!;
  // Old application links open the project's Web app.
  await page.goto(projectBase.replace('/projects/', '/applications/'));
  await expect(page).toHaveURL(projectUrl);
  await page.goto(projectUrl);
  await waitForHydration(page);
  const originalTools = await page
    .getByRole('complementary', { name: 'Project tools' })
    .elementHandle();
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(projectUrl);
  await page
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await page
    .getByRole('button', { name: `Builder ${suffix}`, exact: true })
    .click();
  await expect(
    page.getByRole('combobox', { name: 'Project workspace' }),
  ).toContainText(`Builder ${suffix}`);
  await page
    .getByLabel('Project name')
    .fill('A draft over the current project');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await originalTools?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect.poll(() => new URL(page.url()).pathname).toBe(projectUrl);
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await page
    .locator('main [data-slot="page-header"]')
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/projects');
  await page
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await page
    .getByRole('button', { name: `Builder ${suffix}`, exact: true })
    .click();
  await expect(page.getByLabel('Project name')).toHaveValue('');
  await expect(
    page.getByRole('combobox', { name: 'Project workspace' }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: 'Project workspace' }).click();
  await page
    .getByRole('option', { name: `Builder ${suffix}`, exact: true })
    .click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.goto(workspace);
  await expect(page.locator('[data-slot="sidebar"]').first()).toHaveAttribute(
    'data-collapsible',
    '',
  );
  await page
    .getByRole('link', { name: 'New project', exact: true })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await page
    .getByRole('button', { name: `Builder ${suffix}`, exact: true })
    .click();
  await expect(page.getByLabel('Project name')).toHaveValue('');
});

test('project creation creates workspaces inline and keeps drafts when changing workspace @polish', async ({
  page,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  test.setTimeout(90000);
  const existingName = `Existing ${suffix}`;
  const headerWorkspace = `Header ${suffix}`;
  const newName = `Inline ${suffix}`;
  const projectName = `Inline project ${suffix}`;
  await createAccount(
    page,
    `inline-project-${suffix}@example.test`,
    'Inline owner',
  );
  const workspaceUrl = await createWorkspace(page, existingName);
  await page
    .getByRole('link', { name: 'New project', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await expect(
    dialog.getByRole('button', { name: existingName, exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'New workspace', exact: true })
    .click();
  await expect(
    dialog.getByRole('heading', { name: 'Choose a workspace' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: existingName, exact: true }),
  ).toBeVisible();
  await expect(dialog.locator('[data-slot=workspace-card]')).toContainText(
    '0 projects',
  );
  await dialog.getByLabel('Workspace name').fill(newName);
  await dialog
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toContainText(newName);
  await expect.poll(() => new URL(page.url()).pathname).toBe(workspaceUrl);
  await dialog.getByLabel('Project name').fill(projectName);
  await dialog
    .getByLabel('Description')
    .fill('Preserved when changing workspace.');
  await dialog.getByRole('combobox', { name: 'Project workspace' }).click();
  await page.getByRole('option', { name: existingName, exact: true }).click();
  await expect(dialog.getByLabel('Project name')).toHaveValue(projectName);
  await expect(dialog.getByLabel('Description')).toHaveValue(
    'Preserved when changing workspace.',
  );
  const workspaceControl = await dialog
    .getByRole('combobox', { name: 'Project workspace' })
    .boundingBox();
  await dialog.getByRole('combobox', { name: 'Project workspace' }).click();
  await page
    .getByRole('option', { name: 'New workspace', exact: true })
    .click();
  await expect(dialog.getByLabel('Workspace name')).toBeVisible();
  const inputGroup = dialog.getByRole('group', {
    name: 'New workspace',
    exact: true,
  });
  const groupBefore = await inputGroup.boundingBox();
  expect(groupBefore?.width).toBe(workspaceControl?.width);
  expect(groupBefore?.height).toBe(workspaceControl?.height);
  await expect(inputGroup.getByRole('button').nth(0)).toHaveAccessibleName(
    'Cancel workspace',
  );
  await expect(inputGroup.getByRole('button').nth(1)).toHaveAccessibleName(
    'Create workspace',
  );
  await inputGroup
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a workspace name.');
  expect(await inputGroup.boundingBox()).toEqual(groupBefore);

  await expect(dialog.getByLabel('Project name')).toHaveValue(projectName);
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole('button', { name: 'Cancel workspace', exact: true })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toContainText(existingName);
  await dialog.getByRole('combobox', { name: 'Project workspace' }).click();
  await page
    .getByRole('option', { name: 'New workspace', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Cancel workspace', exact: true })
    .focus();
  await page.keyboard.press('Enter');
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Project workspace' }).click();
  await page
    .getByRole('option', { name: 'New workspace', exact: true })
    .click();
  await dialog.getByLabel('Workspace name').fill(headerWorkspace);
  await dialog
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toContainText(headerWorkspace);
  await expect(dialog.getByLabel('Project name')).toHaveValue(projectName);
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: projectName, exact: true }),
  ).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByTitle(headerWorkspace, { exact: true }),
  ).toHaveAttribute('title', headerWorkspace);
});

test('a first workspace can be created inline and survives cancelling the project @polish', async ({
  page,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  test.setTimeout(90000);
  const workspaceName = `First workspace ${suffix}`;
  await createAccount(
    page,
    `first-workspace-${suffix}@example.test`,
    'First owner',
  );
  await page
    .getByRole('link', { name: 'New project', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await expect(
    dialog.getByRole('button', { name: 'Continue', exact: true }),
  ).toHaveCount(0);
  await dialog
    .getByRole('button', { name: 'New workspace', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter a workspace name.');
  await dialog.getByLabel('Workspace name').fill(workspaceName);
  await dialog
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    dialog.getByRole('combobox', { name: 'Project workspace' }),
  ).toContainText(workspaceName);
  await expect.poll(() => new URL(page.url()).pathname).toBe('/projects');
  await dialog.getByLabel('Project name').fill('Discard this project');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.reload();
  await waitForHydration(page);
  await page
    .getByRole('link', { name: 'New project', exact: true })
    .first()
    .click();
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await dialog
    .getByRole('button', { name: workspaceName, exact: true })
    .click();
  await expect(dialog.getByLabel('Project name')).toHaveValue('');
});
