import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('application icons default to a monogram and can be uploaded and switched', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(page, `icon-owner-${suffix}@example.test`, 'Icon owner');
  const workspaceUrl = await createWorkspace(page, `Icons ${suffix}`);
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    `Portal ${suffix}`,
  );
  const applicationId = applicationUrl.split('/').at(-1);
  const endpoint = `/api/applications/${applicationId}/icon`;
  await page.goto(`/settings/applications/${applicationId}`);
  await waitForHydration(page);
  const picker = page.getByRole('dialog', { name: 'Application icon' });
  const inUse = picker.getByRole('button', { name: 'In use', exact: true });

  function showTab(name: string) {
    return picker.getByRole('tab', { name, exact: true }).click();
  }

  function panelHeight() {
    return picker.evaluate((element) => element.clientHeight);
  }

  async function tabHeight(name: string) {
    await showTab(name);
    await expect(
      picker.getByRole('tab', { name, exact: true }),
    ).toHaveAttribute('data-state', 'active');

    return panelHeight();
  }

  await page.getByRole('button', { name: 'Change icon', exact: true }).click();
  await expect(page).toHaveURL(/icon=monogram/);
  await expect(inUse).toBeVisible();
  await showTab('Custom');
  await expect(page).toHaveURL(/icon=upload/);
  await expect(
    picker.getByRole('button', { name: 'Remove image' }),
  ).toBeHidden();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG5kAAAAASUVORK5CYII=',
    'base64',
  );
  await expect(
    picker.getByRole('tabpanel').locator('[data-slot="avatar-fallback"]'),
  ).toBeVisible();
  await picker.getByLabel('Icon image', { exact: true }).setInputFiles({
    name: 'icon.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg></svg>'),
  });
  await expect(picker.getByRole('status')).toHaveText('', { timeout: 20000 });
  await expect(picker.getByRole('alert')).toContainText(
    'Choose a PNG, JPEG or WebP image up to 1 MB',
  );
  await showTab('Monogram');
  await expect(picker.getByRole('alert')).toBeHidden();
  await picker.getByLabel('Red', { exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await page.getByRole('button', { name: 'Change icon', exact: true }).click();
  await showTab('Monogram');
  await expect(picker.getByLabel('Default', { exact: true })).toBeChecked();
  await showTab('Custom');
  await picker.getByLabel('Icon image', { exact: true }).setInputFiles({
    name: 'icon.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(picker.getByRole('status')).toHaveText('', { timeout: 20000 });
  await expect(inUse).toBeVisible();
  await expect(picker.locator('img')).toBeVisible();
  const stored = await page.request.get(`${endpoint}?source=upload`);
  expect(stored.headers()['content-type']).toBe('image/png');
  expect(stored.headers()['x-content-type-options']).toBe('nosniff');
  await showTab('Monogram');
  await picker.getByLabel('Blue', { exact: true }).check();
  await picker.getByRole('button', { name: 'Use monogram' }).click();
  await expect(inUse).toBeVisible();
  await picker
    .getByRole('button', { name: 'Custom color', exact: true })
    .click();
  await page.getByLabel('Hex value', { exact: true }).fill('#facc16');
  await page.keyboard.press('Escape');
  await picker.getByRole('button', { name: 'Save color' }).click();
  await expect(inUse).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(page).toHaveURL(
    new RegExp(`/settings/applications/${applicationId}$`),
  );
  await page.goto(applicationUrl);
  await waitForHydration(page);
  await showProjectTools(page);
  await expect(
    page.locator(
      'main [aria-label="Project tools"] [data-slot="avatar-fallback"]',
    ),
  ).toHaveText(`P${suffix[0]?.toUpperCase()}`);
  await expect(
    page.locator(
      'main [aria-label="Project tools"] [data-slot="avatar-fallback"]',
    ),
  ).toHaveCSS('background-color', 'rgb(250, 204, 22)');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/settings/applications/${applicationId}?icon=upload`);
  await waitForHydration(page);
  await expect(picker).toHaveAttribute('data-slot', 'drawer-content');
  await page.route(/_serverFn/, async (requestRoute) => {
    if (requestRoute.request().method() === 'POST') {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    await requestRoute.continue();
  });
  const idleHeight = await panelHeight();
  await picker.getByRole('button', { name: 'Use custom icon' }).click();
  await expect(picker.locator('[data-slot="spinner"]')).toBeVisible();
  expect(await panelHeight()).toBe(idleHeight);
  await expect(inUse).toBeVisible();
  await page.unroute(/_serverFn/);

  const height = await tabHeight('Custom');

  for (const name of ['Site logo', 'Monogram', 'Custom']) {
    expect(await tabHeight(name)).toBe(height);
  }

  const other = await browser.newPage();
  await createAccount(other, `icon-other-${suffix}@example.test`, 'Other user');
  const origin = new URL(page.url()).origin;

  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const response = await other.request.fetch(endpoint, {
      method,
      headers: { origin },
      ...(method === 'PUT' ? { data: png } : {}),
    });
    expect(response.ok()).toBe(false);
  }

  const crossOrigin = await page.request.fetch(endpoint, {
    method: 'DELETE',
    headers: { origin: 'https://attacker.test' },
  });
  expect(crossOrigin.status()).toBe(403);
  const invalid = await page.request.put(endpoint, {
    headers: { origin },
    data: Buffer.from('<svg></svg>'),
  });
  expect(invalid.status()).toBe(400);
  await picker.getByRole('button', { name: 'Remove image' }).click();
  await expect(
    picker.getByRole('button', { name: 'Upload image' }),
  ).toBeVisible();
  expect(await panelHeight()).toBe(height);
  await showTab('Site logo');
  await expect(inUse).toBeVisible();
  await other.close();
});

test('workspace images persist privately and fall back to initials', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `image-owner-${suffix}@example.test`,
    'Image owner',
  );
  const name = `Gallery ${suffix}`;
  const workspaceUrl = await createWorkspace(page, name);
  const workspaceId = workspaceUrl.split('/').at(-1);
  const endpoint = `/api/workspaces/${workspaceId}/image`;
  const switcher = page.locator('button[aria-label="Switch workspace"]');
  await expect(switcher.locator('[data-slot="avatar-fallback"]')).toHaveText(
    'G',
  );
  await page.getByRole('link', { name: 'Edit workspace', exact: true }).click();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG5kAAAAASUVORK5CYII=',
    'base64',
  );
  const upload = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint &&
      response.request().method() === 'PUT',
  );
  await page.getByLabel('Workspace image', { exact: true }).setInputFiles({
    name: 'workspace.png',
    mimeType: 'image/png',
    buffer: png,
  });
  const saved = await upload;
  expect(saved.status()).toBe(200);
  expect(saved.headers()['x-execution-id']).toMatch(/^[0-9a-f-]{36}$/);
  const image = switcher.locator('img');
  await expect(image).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(image).toBeVisible();
  const read = await page.request.get(endpoint);
  expect(read.status()).toBe(200);
  expect(read.headers()['content-type']).toBe('image/png');
  expect(read.headers()['cache-control']).toContain('private');
  expect(read.headers()['x-content-type-options']).toBe('nosniff');
  expect(await read.body()).toEqual(png);
  const context = await browser.newContext();
  const other = await context.newPage();
  await createAccount(
    other,
    `image-other-${suffix}@example.test`,
    'Other user',
  );
  expect((await other.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await other.request.put(endpoint, {
        headers: {
          origin: studioOrigin,
          'content-type': 'image/png',
        },
        data: png,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await other.request.delete(endpoint, {
        headers: { origin: studioOrigin },
      })
    ).status(),
  ).toBe(403);
  await context.close();
  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(endpoint)).status()).toBe(401);
  await anonymous.close();
  expect(await (await page.request.get(endpoint)).body()).toEqual(png);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: 'https://untrusted.example',
          'content-type': 'image/png',
        },
        data: png,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: studioOrigin,
          'content-type': 'image/png',
        },
        data: '<svg onload="alert(1)"></svg>',
      })
    ).status(),
  ).toBe(400);
  // Use the browser transport: Workers can reject the upload before consuming
  // its body, which aborts Playwright's Node request-body reader after the 413.
  // Wrangler's local proxy can also drop that connection and answer 500 itself,
  // so ask again until Studio's own answer arrives.
  await expect
    .poll(() =>
      page.evaluate(async (url) => {
        const response = await fetch(url, {
          method: 'PUT',
          headers: { 'content-type': 'image/png' },
          body: new Uint8Array(1024 * 1024 + 1),
        });

        return response.status;
      }, endpoint),
    )
    .toBe(413);
  const remove = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === endpoint &&
      response.request().method() === 'DELETE',
  );
  await page.getByRole('button', { name: 'Remove image', exact: true }).click();
  expect((await remove).status()).toBe(200);
  await expect(switcher.locator('[data-slot="avatar-fallback"]')).toHaveText(
    'G',
  );
  expect((await page.request.get(endpoint)).status()).toBe(404);
});
