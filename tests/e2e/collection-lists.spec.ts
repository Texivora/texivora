import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('a collection is shown on a page from the toolbar, one item for each row', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `collection-lists-${crypto.randomUUID()}@example.test`,
    'List builder',
  );
  const workspace = await createWorkspace(page, 'Lists workspace');
  const pageUrl = await createApplication(page, workspace, 'Blog');

  // A collection, which starts with development samples.
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'New collection', exact: true })
    .getByRole('button', { name: 'Create collection', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Posts', exact: true })
      .getByRole('link', { name: 'New item' }),
  ).toBeVisible();

  await page.goto(pageUrl);
  await waitForHydration(page);
  await page
    .getByRole('toolbar', { name: 'Canvas tools', exact: true })
    .getByRole('button', { name: 'Collection', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Show a collection', exact: true })
    .getByRole('button', { name: 'Posts', exact: true })
    .click();

  // Each sample shows its title, with no query or component made by hand.
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();

  // The list grows with its items, so none of them spill out of it.
  // The new list is selected.
  const box = await canvas.locator('[data-selected]').boundingBox();
  const last = await canvas.getByText('Title 3', { exact: true }).boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(box!.y + box!.height);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();
});
