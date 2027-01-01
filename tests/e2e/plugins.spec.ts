import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  projectResource,
  waitForHydration,
} from './helpers';

const icon = '<path fill="currentColor" d="M3 3h18v18H3z"/>';

function listedPack(name: string) {
  return {
    name,
    total: 2,
    author: { name: 'Open drawers', url: 'https://example.com' },
    license: { title: 'MIT', spdx: 'MIT', url: 'https://example.com/license' },
    samples: ['boat'],
  };
}

/** Stands in for the places that open icon packs are read from. */
async function serveOpenPacks(page: Page) {
  const set = {
    width: 24,
    height: 24,
    icons: { boat: { body: icon }, wave: { body: icon } },
  };

  await page.route('https://api.iconify.design/**', (route) =>
    route.fulfill({
      json: route.request().url().endsWith('/collections')
        ? { harbor: listedPack('Harbor'), river: listedPack('River') }
        : { prefix: 'harbor', ...set },
    }),
  );
  await page.route('https://data.jsdelivr.com/**', (route) =>
    route.fulfill({ json: { version: '1.2.3' } }),
  );
  await page.route('https://cdn.jsdelivr.net/**', (route) =>
    route.fulfill({
      json: route.request().url().includes('spdx-license-list')
        ? { licenseText: 'Copyright (c) <year> <holders>' }
        : { prefix: 'harbor', ...set },
    }),
  );
}

test('an owner finds an open icon pack, installs it and removes it', async ({
  page,
}) => {
  test.setTimeout(90000);
  await serveOpenPacks(page);
  await createAccount(
    page,
    `plugins-${crypto.randomUUID()}@example.test`,
    'Plugins owner',
  );
  const workspace = await createWorkspace(page, 'Plugins workspace');
  await createApplication(page, workspace, 'Plugins test');
  await (await projectResource(page, 'Plugins')).click();
  await expect(page).toHaveURL(/\/plugins$/);
  await expect(
    page.getByRole('navigation', { name: 'Plugin categories' }),
  ).toBeVisible();

  const harbor = page.getByRole('listitem', { name: 'Harbor', exact: true });
  const river = page.getByRole('listitem', { name: 'River', exact: true });
  const theme = page.getByRole('listitem', {
    name: 'Theme toggle',
    exact: true,
  });
  const search = page.getByLabel('Search plugins');
  await expect(harbor).toBeVisible();
  await expect(theme).toBeVisible();
  await search.fill('river');
  await expect(harbor).toBeHidden();
  await expect(river).toBeVisible();
  await search.fill('');
  await expect(page).toHaveURL(/\/plugins$/);
  await page.getByRole('link', { name: 'Icon packs', exact: true }).click();
  await expect(page).toHaveURL(/\/plugins\/categories\/icons\/?$/);
  await expect(theme).toBeHidden();
  await expect(harbor).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter by author' }).click();
  await page.getByRole('option', { name: 'Open drawers', exact: true }).click();
  await expect(page).toHaveURL(/author=Open/);
  await page.getByRole('link', { name: 'Upload icons', exact: true }).click();
  await expect(page).toHaveURL(/\/plugins\/upload\?/);
  await page.getByRole('link', { name: 'Close plugin' }).click();
  await expect(page).toHaveURL(/\/plugins\/categories\/icons\/?\?author=Open/);
  await page.getByRole('combobox', { name: 'Filter by plugin source' }).click();
  await page.getByRole('option', { name: 'Built-in', exact: true }).click();
  await expect(harbor).toBeHidden();
  await page.getByRole('combobox', { name: 'Filter by plugin source' }).click();
  await page.getByRole('option', { name: 'All sources', exact: true }).click();
  await expect(harbor).toBeVisible();

  // One that is canceled can be installed again.
  let release = () => {};

  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('https://data.jsdelivr.com/**', async (route) => {
    await held;
    await route.fallback();
  });
  await harbor.getByRole('button', { name: 'Install Harbor' }).click();
  await harbor
    .getByRole('button', { name: 'Cancel installing Harbor' })
    .click();
  release();
  await harbor.getByRole('button', { name: 'Install Harbor' }).click();
  await expect(harbor.getByText('Installed', { exact: true })).toBeVisible();

  await harbor.getByRole('link', { name: 'Harbor' }).click();
  await expect(page).toHaveURL(/\/plugins\/iconify%3Aharbor/);
  const detail = page.getByRole('article', { name: 'Harbor' });
  // The others stay in reach beside it.
  await expect(river).toBeVisible();

  // Going back brings back the search the plugin was opened from.
  await search.fill('harbor');
  await expect(page).toHaveURL(/q=harbor/);
  await page.goBack();
  await expect(search).toHaveValue('');
  await page.goForward();
  await expect(search).toHaveValue('harbor');
  await expect(detail).toBeVisible();

  // It is the project's, not only this screen's.
  await page.reload();
  await waitForHydration(page);
  // This part of the page can take clicks later than Studio itself.
  const remove = detail.getByRole('button', { name: 'Remove Harbor' });
  const install = detail.getByRole('button', { name: 'Install Harbor' });
  await expect(remove).toBeVisible();
  await expect(async () => {
    // It can be removed by an earlier try that took longer than the check.
    if (await remove.isVisible()) {
      await remove.click({ timeout: 1000 });
    }

    await expect(install).toBeVisible({ timeout: 5000 });
  }).toPass();

  await page.getByRole('link', { name: 'Close plugin' }).click();
  await expect(page).toHaveURL(/\/plugins\/categories\/icons/);
  await expect(search).toHaveValue('harbor');
  await page.getByRole('link', { name: 'All plugins', exact: true }).click();
  await expect(page).toHaveURL(/\/plugins\?/);
  await expect(search).toHaveValue('harbor');
});
