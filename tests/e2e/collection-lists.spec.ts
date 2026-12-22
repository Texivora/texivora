import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  placeElement,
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
  // More items than the canvas draws while editing.
  await page
    .getByRole('region', { name: 'Posts', exact: true })
    .getByRole('button', { name: 'Fill' })
    .click();
  await page
    .getByRole('menuitem', { name: 'Add sample items', exact: true })
    .click();
  const samples = page.getByRole('dialog', {
    name: 'Add sample items',
    exact: true,
  });
  await samples.getByRole('combobox', { name: 'Generate with' }).click();
  await page
    .getByRole('option', { name: 'Basic samples', exact: true })
    .click();
  await samples.getByLabel('Number of items').fill('12');
  await samples.getByRole('button', { name: 'Add items', exact: true }).click();
  await expect(samples).toHaveCount(0);

  await page.goto(pageUrl);
  await waitForHydration(page);
  await freePage(page);
  await placeElement(page, 'Rectangle', 60, 65, 420, 110);
  const frameId = await page
    .locator('[data-selected][data-element-id]')
    .getAttribute('data-element-id');
  await page
    .getByRole('switch', { name: 'Scroll contents', exact: true })
    .click();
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
  await expect(
    canvas.getByText('Title 1', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    canvas.getByText('Title 2', { exact: true }).first(),
  ).toBeVisible();

  // The list grows with its items, so none of them spill out of it.
  // The new list is selected.
  const box = await canvas.locator('[data-selected]').boundingBox();
  const last = await canvas
    .getByText('Title 3', { exact: true })
    .first()
    .boundingBox();
  expect(last!.y + last!.height).toBeLessThanOrEqual(box!.y + box!.height);

  const content = canvas.locator(`[data-node-children="${frameId}"]`);
  await expect(content).toHaveCSS('overflow-y', 'auto');
  await expect
    .poll(() =>
      content.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    )
    .toBe(true);
  await content.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => content.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(
    canvas.getByText('Title 2', { exact: true }).first(),
  ).toBeVisible();
  await expect(canvas.getByText(/^Title \d+$/)).toHaveCount(12);

  // Preview shows every item, as the published page does.
  await page.getByRole('button', { name: 'Preview page', exact: true }).click();
  await expect(canvas.getByText(/^Title \d+$/)).toHaveCount(15);
});

test('a list shows chosen fields of chosen items, in order, as a grid', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `list-panel-${crypto.randomUUID()}@example.test`,
    'List panel',
  );
  const workspace = await createWorkspace(page, 'List panel workspace');
  const pageUrl = await createApplication(page, workspace, 'Journal');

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
  await showProjectTools(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Posts', exact: true })
    .dragTo(canvas, { targetPosition: { x: 150, y: 100 } });
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();

  // The selected list offers its collection's fields; one click adds one.
  const list = page.getByRole('region', { name: 'List', exact: true });
  await list.getByRole('button', { name: 'Add Published on' }).click();
  await expect(canvas.getByText(/2026/)).toHaveCount(3);

  // Newest first.
  await list.getByRole('combobox', { name: 'Sort by' }).click();
  await page.getByRole('option', { name: 'Published on', exact: true }).click();
  await list.getByRole('combobox', { name: 'Sort order' }).click();
  await page.getByRole('option', { name: 'Descending', exact: true }).click();
  await expect
    .poll(async () => {
      const newest = await canvas.getByText('Title 3').boundingBox();
      const oldest = await canvas.getByText('Title 1').boundingBox();

      return newest && oldest ? newest.y < oldest.y : false;
    })
    .toBe(true);

  // Leave one item out, then show only the newest of the rest.
  await list.getByRole('button', { name: 'Add filter' }).click();
  await list.getByRole('combobox', { name: 'Field of filter 1' }).click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  await list.getByRole('combobox', { name: 'Comparison of filter 1' }).click();
  await page.getByRole('option', { name: 'is not', exact: true }).click();
  await list.getByLabel('Value of filter 1').fill('Title 2');
  await expect(canvas.getByText('Title 2', { exact: true })).toHaveCount(0);
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await list.getByRole('radio', { name: 'Grid' }).click();
  await expect(list.getByLabel('Columns')).toHaveValue('3');

  await expect
    .poll(async () => {
      const first = await canvas.getByText('Title 3').boundingBox();
      const second = await canvas.getByText('Title 1').boundingBox();

      return first && second
        ? first.y === second.y && first.x < second.x
        : false;
    })
    .toBe(true);

  // Save immediately so the page has to wait for the list query write.
  await list.getByLabel('Show at most').fill('1');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 1', { exact: true })).toHaveCount(0);
  await expect(canvas.getByText(/2026/)).toHaveCount(1);
  await page
    .getByRole('tree', { name: 'Page layers', exact: true })
    .getByRole('button', { name: 'Posts', exact: true })
    .click();
  await expect(list.getByRole('radio', { name: 'Grid' })).toBeChecked();
  await expect(list.getByLabel('Show at most')).toHaveValue('1');
});
