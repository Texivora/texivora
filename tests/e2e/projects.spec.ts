import { expect, test } from '@playwright/test';
import { createWorkspace, signUp, waitForHydration } from './helpers';

test('project creation preserves drafts across type selection and changes profiles without changing identity', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const name = `Project ${suffix}`;
  await signUp(page, `projects-${suffix}@example.test`, 'Project owner');
  const workspace = await createWorkspace(page, `Builder ${suffix}`);
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Application Build/ }).click();
  await expect(
    dialog.locator('[data-slot="dialog-footer"] button'),
  ).toHaveCount(2);
  await expect(
    dialog.getByRole('button', { name: 'Back to project types' }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Back', exact: true }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCSS('cursor', 'pointer');
  await dialog.getByLabel('Project name').fill(name);
  await dialog.getByRole('button', { name: 'Back to project types' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Create project', exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Application Build/ }).click();
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await dialog.screenshot({
    path: testInfo.outputPath('project-creation.png'),
  });
  await dialog.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'Static site', exact: true }).click();
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await expect(page).toHaveURL(/type=static-site/);
  await page.goBack();
  await expect(
    dialog.getByRole('combobox', { name: 'Project type' }),
  ).toContainText('Application');
  await expect(dialog.getByLabel('Project name')).toHaveValue(name);
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const projectUrl = new URL(page.url()).pathname;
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
        const header = document.querySelector('main [data-slot="page-header"]');

        if (!rail || !sidebar || !header) {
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
  await page.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'CMS', exact: true }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation.getByRole('figure')).toHaveAccessibleName(
    'Project type changes from Application to CMS',
  );
  await expect(
    confirmation.getByText('Everything you have stays'),
  ).toBeVisible();
  await expect(
    confirmation.getByRole('button', { name: 'Change to CMS', exact: true }),
  ).toBeInViewport();
  await confirmation.screenshot({
    path: testInfo.outputPath('project-type-confirmation.png'),
  });
  await expect(
    page.getByRole('complementary', {
      name: 'Project tools',
      includeHidden: true,
    }),
  ).toContainText('Pages');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    confirmation.getByRole('button', { name: 'Change to CMS', exact: true }),
  ).toBeInViewport();
  await confirmation.screenshot({
    path: testInfo.outputPath('project-type-mobile.png'),
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await confirmation.getByRole('button', { name: 'Keep Application' }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(
    page.getByRole('combobox', { name: 'Project type' }),
  ).toBeFocused();
  await page.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'CMS', exact: true }).click();
  await confirmation
    .getByRole('button', { name: 'Change to CMS', exact: true })
    .click();
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toContainText('Collections');
  await expect(page).toHaveURL(projectUrl);
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toContainText('Collections');
  await page.goto(projectUrl.replace('/projects/', '/applications/'));
  await expect(page).toHaveURL(projectUrl);
  await waitForHydration(page);
  const originalTools = await page
    .getByRole('complementary', { name: 'Project tools' })
    .elementHandle();
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(projectUrl);
  await page.getByRole('button', { name: /^Application Build/ }).click();
  await expect(
    page.getByRole('combobox', { name: 'Project workspace' }),
  ).toHaveCount(0);
  await page
    .getByLabel('Project name')
    .fill('A draft over the current project');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await originalTools?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect(page).toHaveURL(projectUrl);
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await page
    .locator('main [data-slot="page-header"]')
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/projects');
  await page.getByRole('button', { name: /^Application Build/ }).click();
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
  await page.getByRole('button', { name: /^Application Build/ }).click();
  await expect(page.getByLabel('Project name')).toHaveValue('');
});
