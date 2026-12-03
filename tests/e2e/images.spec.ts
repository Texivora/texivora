import { expect, test } from '@playwright/test';
import { createApplication, createWorkspace, signUp } from './helpers';

test('application icons default to a monogram and can be uploaded and switched', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUp(page, `icon-owner-${suffix}@example.test`, 'Icon owner');
  const workspaceUrl = await createWorkspace(page, `Icons ${suffix}`);
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    `Portal ${suffix}`,
  );
  const applicationId = applicationUrl.split('/').at(-1);
  const endpoint = `/api/applications/${applicationId}/icon`;
  await page.goto(`/settings/applications/${applicationId}`);
  const monogram = page.getByRole('button', { name: 'Monogram', exact: true });
  const uploaded = page.getByRole('button', { name: 'Uploaded', exact: true });
  const siteIcon = page.getByRole('button', { name: 'Site icon', exact: true });
  await expect(siteIcon).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded).toBeDisabled();
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG5kAAAAASUVORK5CYII=',
    'base64',
  );
  await page.getByLabel('Upload icon', { exact: true }).setInputFiles({
    name: 'icon.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await expect(uploaded).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded.locator('img')).toBeVisible();
  const stored = await page.request.get(`${endpoint}?source=upload`);
  expect(stored.headers()['content-type']).toBe('image/png');
  expect(stored.headers()['x-content-type-options']).toBe('nosniff');
  await monogram.click();
  await expect(monogram).toHaveAttribute('aria-pressed', 'true');
  await page.goto(applicationUrl);
  await expect(
    page.locator(
      'main [data-slot="page-header"] [data-slot="avatar-fallback"]',
    ),
  ).toHaveText(`P${suffix[0]?.toUpperCase()}`);
  await page.goto(`/settings/applications/${applicationId}`);
  await uploaded.click();
  await expect(uploaded).toHaveAttribute('aria-pressed', 'true');
  const other = await browser.newPage();
  await signUp(other, `icon-other-${suffix}@example.test`, 'Other user');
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
  await page
    .getByRole('button', { name: 'Remove uploaded icon', exact: true })
    .click();
  await expect(siteIcon).toHaveAttribute('aria-pressed', 'true');
  await expect(uploaded).toBeDisabled();
  await other.close();
});

test('workspace images persist privately and fall back to initials', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await signUp(page, `image-owner-${suffix}@example.test`, 'Image owner');
  const name = `Gallery ${suffix}`;
  const workspaceUrl = await createWorkspace(page, name);
  const workspaceId = workspaceUrl.split('/').at(-1);
  const endpoint = `/api/workspaces/${workspaceId}/image`;
  const switcher = page.locator('button[aria-label="Switch workspace"]');
  await expect(switcher.locator('[data-slot="avatar-fallback"]')).toHaveText(
    'G',
  );
  await page.goto(
    workspaceUrl.replace('/workspaces/', '/settings/workspaces/'),
  );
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
  await expect(image).toBeVisible();
  const read = await page.request.get(endpoint);
  expect(read.status()).toBe(200);
  expect(read.headers()['content-type']).toBe('image/png');
  expect(read.headers()['cache-control']).toContain('private');
  expect(read.headers()['x-content-type-options']).toBe('nosniff');
  expect(await read.body()).toEqual(png);
  const context = await browser.newContext();
  const other = await context.newPage();
  await signUp(other, `image-other-${suffix}@example.test`, 'Other user');
  expect((await other.request.get(endpoint)).status()).toBe(403);
  expect(
    (
      await other.request.put(endpoint, {
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: png,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await other.request.delete(endpoint, {
        headers: { origin: 'http://localhost:3000' },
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
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: '<svg onload="alert(1)"></svg>',
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await page.request.put(endpoint, {
        headers: {
          origin: 'http://localhost:3000',
          'content-type': 'image/png',
        },
        data: Buffer.alloc(1024 * 1024 + 1),
      })
    ).status(),
  ).toBe(413);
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
