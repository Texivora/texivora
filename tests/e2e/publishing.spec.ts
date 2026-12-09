import { expect, type Page, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  waitForHydration,
} from './helpers';

async function openPublish(page: Page) {
  await page.getByRole('link', { name: 'Publish', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();

  return dialog;
}

test('an owner publishes saved pages, republishes changes and unpublishes', async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `publish-${crypto.randomUUID()}@example.test`,
    'Site owner',
  );
  const workspace = await createWorkspace(page, 'Publishing workspace');
  await createApplication(page, workspace, 'Publish test');
  await placeElement(page, 'Text', 60, 60, 320, 60);
  await page.getByLabel('Text content').fill('Hello visitors');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const slug = `site-${crypto.randomUUID().slice(0, 8)}`;
  const siteUrl = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  let dialog = await openPublish(page);
  await expect(dialog.getByLabel('Site address')).toHaveValue('publish-test');
  await dialog.getByLabel('Site address').fill('www');
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog.getByText('That address is reserved.')).toBeVisible();
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog.getByText('Live', { exact: true }).first()).toBeVisible();
  await expect(dialog.getByRole('link', { name: siteUrl })).toHaveAttribute(
    'href',
    siteUrl,
  );
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();

  const site = await context.newPage();
  await site.goto(siteUrl);
  await expect(site.getByText('Hello visitors')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByLabel('Text content').fill('Hello again');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  dialog = await openPublish(page);
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Publish changes', exact: true })
    .click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(2);
  await expect(dialog.getByRole('listitem').first()).toContainText('#2');
  await expect(dialog.getByRole('listitem').first()).toContainText(
    'Site owner',
  );

  await site.reload();
  await expect(site.getByText('Hello again')).toBeVisible();

  await dialog.getByRole('button', { name: 'Unpublish', exact: true }).click();
  await expect(
    dialog.getByText('Not published', { exact: true }),
  ).toBeVisible();
  expect((await site.reload())?.status()).toBe(404);

  // The open state is part of the URL, so a reload keeps the dialog open.
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByRole('dialog', { name: 'Publish' })).toBeVisible();
});
