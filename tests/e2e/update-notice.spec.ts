import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createAccount } from './helpers';

test('the version endpoint reports this version and is never cached', async ({
  request,
}) => {
  const manifest = JSON.parse(
    await readFile('apps/studio/package.json', 'utf8'),
  );
  const response = await request.get('/api/version');

  expect(await response.json()).toEqual({ version: manifest.version });
  expect(response.headers()['cache-control']).toBe('no-store');
});

test('login refreshes silently once and never shows a toast @polish', async ({
  page,
}) => {
  let loads = 0;
  page.on('load', () => {
    loads += 1;
  });
  await page.route('**/api/version', (route) =>
    route.fulfill({ json: { version: '99.0.0' } }),
  );
  await page.goto('/login');
  await expect.poll(() => loads).toBe(2);
  await page.waitForTimeout(2000);
  expect(loads).toBe(2);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});

test('login keeps entered credentials when Studio is outdated @polish', async ({
  page,
}) => {
  let isOutdated = false;
  let loads = 0;
  await page.route('**/api/version', (route) =>
    isOutdated
      ? route.fulfill({ json: { version: '99.0.0' } })
      : route.continue(),
  );
  const checked = page.waitForResponse('**/api/version');
  await page.goto('/login');
  await checked;
  page.on('load', () => {
    loads += 1;
  });
  await page.getByLabel('Email address').fill('client@example.test');
  await page.getByLabel('Email address').blur();
  isOutdated = true;
  const rechecked = page.waitForResponse('**/api/version');
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
  );
  await rechecked;
  await page.waitForTimeout(1000);
  expect(loads).toBe(0);
  await expect(page.getByLabel('Email address')).toHaveValue(
    'client@example.test',
  );
});

test('an outdated tab offers a refresh @polish', async ({ page }) => {
  let isOutdated = true;
  await page.route('**/api/version', async (route) => {
    if (isOutdated) {
      await route.fulfill({ json: { version: '99.0.0' } });
    } else {
      await route.continue();
    }
  });
  await createAccount(
    page,
    `update-${crypto.randomUUID()}@example.test`,
    'Update Tester',
  );
  const toast = page.locator('[data-sonner-toast]');
  await expect(toast).toContainText('Studio is out of date');
  await expect(toast).toContainText('version 99.0.0');

  isOutdated = false;
  const reloaded = page.waitForEvent('load');
  const checked = page.waitForResponse('**/api/version');
  await toast.getByRole('button', { name: 'Refresh' }).click();
  await reloaded;
  await checked;
  await page.waitForTimeout(500);
  await expect(toast).toHaveCount(0);
});

test('dismissing the toast keeps an open dialog and its text @polish', async ({
  page,
}) => {
  await page.route('**/api/version', (route) =>
    route.fulfill({ json: { version: '99.0.0' } }),
  );
  await createAccount(
    page,
    `update-${crypto.randomUUID()}@example.test`,
    'Update Tester',
  );
  await page.goto('/workspaces?editor=new');
  const dialog = page.getByRole('dialog');
  const field = dialog.getByRole('textbox').first();
  await field.fill('Unsaved text');
  const toast = page.locator('[data-sonner-toast]');
  await toast
    .getByRole('button', { name: 'Close toast', includeHidden: true })
    .click();
  await expect(toast).toHaveCount(0);
  await expect(field).toHaveValue('Unsaved text');
});
