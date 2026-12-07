import { expect, test } from '@playwright/test';
import { createWorkspace, signUp, waitForHydration } from './helpers';

test('project creation preserves drafts across type selection and changes profiles without changing identity', async ({
  page,
}) => {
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
  await dialog.getByLabel('Project name').fill(name);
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
  await expect(page.locator('[data-slot="sidebar"]').first()).toHaveAttribute(
    'data-collapsible',
    'icon',
  );
  await page.getByRole('link', { name: 'Project type', exact: true }).click();
  await page.getByRole('combobox', { name: 'Project type' }).click();
  await page.getByRole('option', { name: 'CMS', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(
    'stored notes are retained',
  );
  await page.getByRole('button', { name: 'Apply type' }).click();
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
