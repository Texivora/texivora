import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  freePage,
  waitForHydration,
} from './helpers';

test('puts what a plugin draws on a page, changes it and publishes it', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `elements-${crypto.randomUUID()}@example.test`,
    'Elements owner',
  );
  const workspace = await createWorkspace(page, 'Elements workspace');
  await createApplication(page, workspace, 'Elements');
  await freePage(page);
  await page.getByRole('button', { name: 'Elements', exact: true }).click();
  await page.getByRole('button', { name: /^Callout/ }).click();

  const canvas = page.getByLabel('Page canvas', { exact: true });
  const callout = canvas.locator('[data-element-type="plugin"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await expect(callout).toContainText('Good to know');

  // The plugin says what can be changed about it.
  const title = inspector.getByLabel('Title', { exact: true });
  await title.fill('Open <late>');
  await title.blur();
  await expect(callout).toContainText('Open <late>');

  // Its CSS is only about its own parts, and loads nothing.
  const css = inspector.getByLabel('CSS of root', { exact: true });
  await css.fill('background: url(https://example.com/a.png);');
  await css.blur();
  await expect(inspector.getByText(/This CSS can’t be used/)).toBeVisible();
  await css.fill('background: rgb(1, 2, 3);');
  await css.blur();
  await expect(callout.locator('strong').locator('..')).toHaveCSS(
    'background-color',
    'rgb(1, 2, 3)',
  );

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The first save of a project offers to publish it.
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `site-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    page.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(
    site.getByText('Open <late>', { exact: true }).locator('..'),
  ).toHaveCSS('background-color', 'rgb(1, 2, 3)');

  await page.reload();
  await waitForHydration(page);
  await expect(callout).toContainText('Open <late>');
});
