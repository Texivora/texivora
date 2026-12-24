import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  waitForHydration,
} from './helpers';

test('an owner finds an icon in an installed pack, places it and publishes it', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `page-icons-${crypto.randomUUID()}@example.test`,
    'Icons owner',
  );
  const workspace = await createWorkspace(page, 'Page icons workspace');
  await createApplication(page, workspace, 'Icon site');
  const editor = page.url();

  // Without a pack, the picker says where icons come from.
  await page.getByRole('button', { name: 'Icon', exact: true }).click();
  const picker = page.getByRole('dialog', { name: 'Icons' });
  await picker.getByRole('link', { name: 'Install a pack' }).click();
  await page.getByRole('button', { name: 'Install Lucide' }).click();
  const lucide = page.getByRole('listitem', { name: 'Lucide', exact: true });
  await expect(lucide.getByText('Installed', { exact: true })).toBeVisible();
  await lucide.getByRole('link', { name: 'Lucide' }).click();
  await expect(
    page.getByRole('button', { name: 'Remove Lucide' }),
  ).toBeVisible();

  const plugins = page.url();

  await page.goto(editor);
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Icon', exact: true }).click();
  await picker.getByLabel('Search icons').fill('rocket');
  await picker.getByRole('button', { name: 'rocket', exact: true }).click();
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const icon = canvas.locator('[data-element-type="icon"]');
  await expect(icon.locator('svg path').first()).toBeAttached();
  await page.getByLabel('Icon label').fill('Launch');
  await page.getByLabel('Icon label').blur();
  await expect(icon.getByRole('img', { name: 'Launch' })).toBeVisible();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `icons-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  // The page needs the pack now, so it stays.
  await page.goto(plugins);
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Remove Lucide' }).click();
  await expect(
    page.getByText('Its icons are still used: Home.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Remove Lucide' }),
  ).toBeVisible();

  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  const published = site.getByRole('img', { name: 'Launch' });
  await expect(published).toBeVisible();
  await expect(published.locator('path').first()).toBeAttached();
  // The site carries the license its icons have to come with.
  const license = await site.goto(
    new URL('/_site/icon-licenses.txt', site.url()).href,
  );
  expect(await license?.text()).toContain('Lucide Icons and Contributors');
});
