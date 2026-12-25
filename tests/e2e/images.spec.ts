import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import { createAccount, createWorkspace, waitForHydration } from './helpers';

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
