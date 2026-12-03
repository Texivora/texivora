import { expect, type Page, test } from '@playwright/test';
import { pageAction, signUpWithForm } from './helpers';

async function manageWorkspaces(page: Page) {
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: 'Manage workspaces…', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Workspaces', exact: true }),
  ).toBeVisible();
}

async function expectContentLayout(page: Page, title: string) {
  const header = page.locator('main [data-slot="page-header"]');
  await expect(header).toHaveCount(1);
  await expect(
    header.getByRole('heading', { name: title, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'Toggle Sidebar' }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'More actions' }),
  ).toBeVisible();
  await expect(header.getByText('Studio', { exact: true })).toHaveCount(0);
  await expect
    .poll(() =>
      header.evaluate((element) => element.getBoundingClientRect().top),
    )
    .toBe(0);
  const main = await page.locator('main').boundingBox();
  const content = await page
    .locator('main [data-slot="page-content"]')
    .boundingBox();
  expect(content?.x).toBe(main?.x);
  expect(content?.width).toBe(main?.width);
}

async function openAndCreateWorkspace(page: Page, name: string) {
  await manageWorkspaces(page);
  await pageAction(page, 'New workspace');
  await expect(page).toHaveURL(/editor=new/);
  await expect(
    page.getByRole('dialog', { name: 'New workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/editor=new/);
  await page.goBack();
  await expect(
    page.getByRole('dialog', { name: 'New workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'New workspace', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await expectContentLayout(page, name);

  return new URL(page.url()).pathname;
}

async function openAndCreateApplication(page: Page, name: string) {
  await page
    .getByRole('navigation', { name: 'Application navigation' })
    .getByRole('link', { name: 'Add application', exact: true })
    .click();
  await expect(page).toHaveURL(/panel=create-application/);
  await expect(
    page.getByRole('dialog', { name: 'Register application', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('dialog', { name: 'Register application', exact: true })
      .getByRole('heading'),
  ).toHaveCount(1);
  await expect(
    page
      .getByRole('dialog', { name: 'Register application', exact: true })
      .locator('[data-slot="card"]'),
  ).toHaveCount(0);
  await page.getByLabel('Application name').fill(name);
  await page.getByLabel('External URL').fill('https://example.com');
  await page.getByLabel('Description').fill('A real persisted application.');
  await page.getByRole('button', { name: 'Save application' }).click();
  await expect(
    page.getByRole('heading', { name, exact: true, level: 1 }),
  ).toBeVisible();
  await expectContentLayout(page, name);

  return new URL(page.url()).pathname;
}

test('workspace CRUD supports renaming, cancellation and confirmed deletion through its context menu', async ({
  page,
}) => {
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUpWithForm(page, `crud-${suffix}@example.test`, 'Workspace owner');
  const workspaceUrl = await openAndCreateWorkspace(page, `Original ${suffix}`);
  const applicationUrl = await openAndCreateApplication(
    page,
    `Delete application ${suffix}`,
  );
  await page.goto(
    workspaceUrl.replace('/workspaces/', '/settings/workspaces/'),
  );
  const name = `Renamed ${suffix}`;
  await page.getByLabel('Workspace name').fill(name);
  await page.getByRole('button', { name: 'Save workspace' }).click();
  await expect(
    page.getByRole('heading', { name, level: 1, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name, exact: true })
    .click({ button: 'right' });
  await page
    .locator('[data-slot="context-menu-content"]')
    .getByRole('menuitem', { name: 'Delete workspace', exact: true })
    .click();
  await expect(page).toHaveURL(/panel=delete/);
  await expect(
    page.getByRole('button', { name: 'Delete workspace', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await pageAction(page, 'Edit workspace');
  await page
    .getByRole('link', { name: 'Delete workspace', exact: true })
    .click();
  await page.getByLabel('Type the workspace name to confirm').fill(name);
  await page
    .getByRole('button', { name: 'Delete workspace', exact: true })
    .click();
  await expect(page).toHaveURL('/workspaces');
  await expect(
    page.getByRole('link', { name: `Open ${name}`, exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(
    0,
  );
  await page.keyboard.press('Escape');
  await page.goto(workspaceUrl);
  await expect(
    page.getByRole('heading', { name: 'Workspace unavailable' }),
  ).toBeVisible();
  await page.goto(applicationUrl);
  await expect(
    page.getByRole('heading', { name: 'Application unavailable' }),
  ).toBeVisible();
});
