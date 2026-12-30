import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createAccount, createWorkspace, waitForHydration } from './helpers';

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

test('Studio draws what plugins put in it, and they reach the core', async ({
  page,
}) => {
  await createAccount(
    page,
    `updates-${crypto.randomUUID()}@example.test`,
    'Updates Tester',
  );
  await createWorkspace(page, 'Updates');
  const workspace = new URL(page.url()).pathname;
  await page.goto('/settings/appearance');
  await waitForHydration(page);
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByRole('button', { name: 'Check for updates' }).click();
  await expect(
    settings.getByText('You have the newest version.'),
  ).toBeVisible();

  await page.route('**/api/version*', (route) =>
    route.fulfill({
      json: {
        version: '99.0.0',
        notes: [{ version: '99.0.0', changes: ['Roles are a plugin.'] }],
        earlier: 0,
      },
    }),
  );
  await settings.getByRole('button', { name: 'Check for updates' }).click();
  await expect(
    settings.getByText('Version 99.0.0 is available.'),
  ).toBeVisible();

  // What is typed in a form would be lost, so it asks first.
  await page.goto(`/settings${workspace}`);
  await waitForHydration(page);
  await settings.getByLabel('Workspace name').fill('Not saved');
  await settings.getByRole('button', { name: 'Update' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('refreshing loses those');
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  const update = page.getByRole('button', { name: /Refresh to update Studio/ });
  // The page behind the settings can draw it again just as the mouse gets there.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await update.hover();
    await expect(page.getByText('Roles are a plugin.')).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 10000 });
  await page.unroute('**/api/version*');
  await Promise.all([page.waitForEvent('load'), update.click()]);
});
