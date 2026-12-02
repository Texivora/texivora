import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

async function register(page: Page) {
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Update Tester');
  await page
    .getByLabel('Email address')
    .fill(`update-${crypto.randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('Local-test-password-123!');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Applications', exact: true }),
  ).toBeVisible();
}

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

test('login refreshes silently once and never shows a toast', async ({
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

test('login keeps entered credentials when Studio is outdated', async ({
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

test('an up-to-date tab shows no update toast', async ({ page }) => {
  const checked = page.waitForResponse('**/api/version');
  await register(page);
  await checked;
  await page.waitForTimeout(500);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
});

test('an outdated tab offers a refresh', async ({ page }) => {
  let isOutdated = true;
  await page.route('**/api/version', async (route) => {
    if (isOutdated) {
      await route.fulfill({ json: { version: '99.0.0' } });
    } else {
      await route.continue();
    }
  });
  await register(page);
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

test('signing out removes the toast and a failed check shows nothing', async ({
  page,
}) => {
  await page.route('**/api/version', (route) =>
    route.fulfill({ json: { version: '99.0.0' } }),
  );
  await register(page);
  const toast = page.locator('[data-sonner-toast]');
  await expect(toast).toBeVisible();

  await page.route('**/api/version', (route) => route.fulfill({ status: 500 }));
  const failed = page.waitForResponse('**/api/version');
  await page.reload();
  await failed;
  await expect(toast).toHaveCount(0);

  await page.unroute('**/api/version');
  await page.route('**/api/version', (route) =>
    route.fulfill({ json: { version: '99.0.0' } }),
  );
  await page.reload();
  await expect(toast).toBeVisible();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');
  await expect(toast).toHaveCount(0);
});

for (const [name, size] of [
  ['dialog', { width: 1280, height: 800 }],
  ['drawer', { width: 390, height: 844 }],
] as const) {
  test(`dismissing the toast keeps an open ${name} and its text`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.route('**/api/version', (route) =>
      route.fulfill({ json: { version: '99.0.0' } }),
    );
    await register(page);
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
}
