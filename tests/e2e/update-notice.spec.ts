import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  waitForHydration,
} from './helpers';

test('the version endpoint reports this version and is never cached', async ({
  request,
}) => {
  const manifest = JSON.parse(
    await readFile('apps/studio/package.json', 'utf8'),
  );
  const response = await request.get('/api/version');

  expect(await response.json()).toEqual({ version: manifest.version });
  expect(response.headers()['cache-control']).toBe('no-store');

  // With the running version, it lists the release notes since then.
  const since = await request.get('/api/version?since=0.0.1');
  expect(await since.json()).toMatchObject({
    version: manifest.version,
    notes: expect.any(Array),
    earlier: expect.any(Number),
  });
  const invalid = await request.get('/api/version?since=latest');
  expect(await invalid.json()).toEqual({ version: manifest.version });
});

test('login refreshes silently once and never shows a toast @polish', async ({
  page,
}) => {
  let loads = 0;
  page.on('load', () => {
    loads += 1;
  });
  await page.route('**/api/version*', (route) =>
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
  await page.route('**/api/version*', (route) =>
    isOutdated
      ? route.fulfill({ json: { version: '99.0.0' } })
      : route.continue(),
  );
  const checked = page.waitForResponse('**/api/version*');
  await page.goto('/login');
  await checked;
  page.on('load', () => {
    loads += 1;
  });
  await page.getByLabel('Email address').fill('client@example.test');
  await page.getByLabel('Email address').blur();
  isOutdated = true;
  const rechecked = page.waitForResponse('**/api/version*');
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

const update = {
  version: '99.0.0',
  notes: [
    {
      version: '99.0.0',
      changes: ['Pages can be `duplicated` from the page menu.'],
    },
  ],
  earlier: 6,
};

test('an outdated tab offers a refresh from the side rail @polish', async ({
  page,
}) => {
  let isOutdated = true;
  await page.route('**/api/version*', async (route) => {
    if (isOutdated) {
      await route.fulfill({ json: update });
    } else {
      await route.continue();
    }
  });
  await createAccount(
    page,
    `update-${crypto.randomUUID()}@example.test`,
    'Update Tester',
  );
  const rail = page.getByRole('complementary', { name: 'Studio tools' });
  const icon = rail.getByRole('button', {
    name: 'Refresh to update Studio to version 99.0.0',
    exact: true,
  });
  await expect(icon).toBeVisible();
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);

  // Hovering shows what changed, with inline code and older versions summed up.
  await icon.hover();
  const card = page.getByLabel('Studio update', { exact: true });
  await expect(card).toContainText('Studio 99.0.0 is available');
  await expect(card.locator('code')).toHaveText('duplicated');
  await expect(card).toContainText('And 6 earlier updates.');

  isOutdated = false;
  const reloaded = page.waitForEvent('load');
  await card.getByRole('button', { name: 'Refresh', exact: true }).click();
  await reloaded;
  await waitForHydration(page);
  await expect(icon).toHaveCount(0);
});

test('Back to website sits in the account menu', async ({ page }) => {
  await createAccount(
    page,
    `website-${crypto.randomUUID()}@example.test`,
    'Website Tester',
  );
  const rail = page.getByRole('complementary', { name: 'Studio tools' });
  await expect(
    rail.getByRole('link', { name: 'Back to website', exact: true }),
  ).toHaveCount(0);
  await rail.getByRole('button', { name: 'Account menu', exact: true }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Back to website', exact: true }),
  ).toHaveAttribute('href', /^https?:\/\//);
});

test('refreshing with unsaved changes asks first @polish', async ({ page }) => {
  await page.route('**/api/version*', (route) =>
    route.fulfill({ json: update }),
  );
  await createAccount(
    page,
    `update-${crypto.randomUUID()}@example.test`,
    'Update Tester',
  );
  const workspace = await createWorkspace(page, 'Update workspace');
  await createApplication(page, workspace, 'Update site');
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Unsaved text');
  let loads = 0;
  page.on('load', () => {
    loads += 1;
  });
  await page
    .getByRole('button', {
      name: 'Refresh to update Studio to version 99.0.0',
      exact: true,
    })
    .click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Refresh with unsaved changes?');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(loads).toBe(0);
  await expect(page.getByLabel('Text content')).toHaveValue('Unsaved text');

  // Leaving with a draft still makes the browser ask.
  let browserPrompts = 0;
  page.on('dialog', (prompt) => {
    browserPrompts += 1;
    void prompt.accept();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  expect(browserPrompts).toBe(1);
  await expect(page.getByLabel('Text content')).toHaveValue('Unsaved text');

  // Confirming in Studio refreshes at once, without the browser asking
  // again, and the draft comes back.
  await page
    .getByRole('button', {
      name: 'Refresh to update Studio to version 99.0.0',
      exact: true,
    })
    .click();
  const reloaded = page.waitForEvent('load');
  await dialog.getByRole('button', { name: 'Refresh', exact: true }).click();
  await reloaded;
  await waitForHydration(page);
  expect(browserPrompts).toBe(1);
  await expect(page.getByLabel('Text content')).toHaveValue('Unsaved text');
});
