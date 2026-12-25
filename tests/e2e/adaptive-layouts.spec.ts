import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageWidth,
  placeElement,
  selectedNodeId,
  showProjectTools,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('a spread out row adapts to phones on its own and on the published site', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `adaptive-${crypto.randomUUID()}@example.test`,
    'Adaptive owner',
  );
  const workspace = await createWorkspace(page, 'Adaptive workspace');
  await createApplication(page, workspace, 'Adaptive test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await freePage(page);

  // A 924 pixel row in the middle of the desktop page, its two squares
  // spread apart.
  await placeElement(page, 'Rectangle', 258, 100, 924, 600);
  const rowId = (await selectedNodeId(page))!;
  const row = canvas.locator(`[data-node-children="${rowId}"]`);
  await inspector.getByRole('radio', { name: 'Horizontal' }).click();
  await inspector.getByRole('switch', { name: 'Space between' }).click();
  await placeElement(page, 'Rectangle', 300, 200, 272, 272);
  await placeElement(page, 'Rectangle', 800, 200, 272, 272);
  await expect(row.locator(':scope > [data-element-id]')).toHaveCount(2);
  await expect(row).toHaveCSS('flex-direction', 'row');

  // Phones get a column that fits the screen, with nothing set by hand.
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(row).toHaveCSS('flex-direction', 'column');
  await expect
    .poll(() =>
      canvas
        .locator(`[data-element-id="${rowId}"]`)
        .evaluate((element) => (element as HTMLElement).offsetWidth),
    )
    .toBeLessThanOrEqual(393);

  // The inspector says so, and can keep the desktop layout instead.
  // The column's empty right side, beside its squares.
  const rowElement = canvas.locator(`[data-element-id="${rowId}"]`);
  const rowBox = (await rowElement.boundingBox())!;
  await page.mouse.click(rowBox.x + rowBox.width - 4, rowBox.y + 4);
  await expect.poll(() => selectedNodeId(page)).toBe(rowId);
  await inspector
    .getByRole('button', { name: 'Layout adapted for Phone' })
    .click();
  // The feedback button can cover the menu's lower edge.
  await page
    .getByRole('menuitem', { name: 'Keep Desktop values' })
    .press('Enter');
  await expect(row).toHaveCSS('flex-direction', 'row');
  await inspector
    .getByRole('button', { name: 'Layout changed on Phone' })
    .click();
  await page
    .getByRole('menuitem', { name: 'Reset to automatic' })
    .press('Enter');
  await expect(row).toHaveCSS('flex-direction', 'column');

  await sizes.getByRole('radio', { name: 'Desktop (designed for)' }).click();
  await expect(row).toHaveCSS('flex-direction', 'row');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  const slug = `adaptive-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  // On a phone, the squares sit one above the other inside the screen,
  // keeping the height they filled in the row.
  const phone = await browser.newPage({
    viewport: { width: 393, height: 852 },
  });
  await phone.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(phone.locator('body')).toBeVisible();
  const squares = await phone.locator('div').evaluateAll((elements) =>
    elements
      .map((element) => element.getBoundingClientRect())
      .filter(
        (box) =>
          Math.round(box.width) === 272 && Math.round(box.height) === 600,
      )
      .map((box) => ({
        x: box.x,
        y: box.y,
        right: box.right,
        height: box.height,
      })),
  );
  // Each element is an outer box and its content box; count each square once.
  const distinct = squares.filter(
    (square, index) =>
      squares.findIndex((other) => other.y === square.y) === index,
  );
  expect(distinct).toHaveLength(2);
  expect(distinct[1]!.y).toBeGreaterThanOrEqual(
    distinct[0]!.y + distinct[0]!.height,
  );

  for (const square of distinct) {
    expect(square.x).toBeGreaterThanOrEqual(0);
    expect(square.right).toBeLessThanOrEqual(393);
  }

  await phone.close();
});

test('theme text styles shrink on phones in Studio and on the published site', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `adaptive-type-${crypto.randomUUID()}@example.test`,
    'Adaptive type owner',
  );
  const workspace = await createWorkspace(page, 'Adaptive type workspace');
  await createApplication(page, workspace, 'Adaptive type test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await freePage(page);

  await placeElement(page, 'Text', 60, 60, 320, 80);
  const headingId = (await selectedNodeId(page))!;
  const heading = canvas.locator(`[data-element-id="${headingId}"]`);
  await page.getByRole('combobox', { name: 'Text style' }).click();
  await page.getByRole('option', { name: 'Heading 1', exact: true }).click();
  await expect(heading).toHaveCSS('font-size', '48px');

  // The style is the theme's, and still shrinks with the page on phones.
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect(heading).toHaveCSS('font-size', '34px');
  await expect(page.getByRole('combobox', { name: 'Text style' })).toHaveText(
    'Heading 1',
  );
  await sizes.getByRole('radio', { name: 'Desktop (designed for)' }).click();
  await expect(heading).toHaveCSS('font-size', '48px');
  const text = (await heading.textContent())!.trim();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  const slug = `adaptive-type-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  const site = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  const phone = await browser.newPage({
    viewport: { width: 393, height: 852 },
  });
  await phone.goto(site);
  await expect(phone.getByText(text, { exact: true })).toHaveCSS(
    'font-size',
    '34px',
  );
  await phone.setViewportSize({ width: 1440, height: 900 });
  await expect(phone.getByText(text, { exact: true })).toHaveCSS(
    'font-size',
    '48px',
  );
  await phone.close();
});

test('a phone page keeps its content in a centered column on tablets', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `adaptive-phone-${crypto.randomUUID()}@example.test`,
    'Adaptive phone owner',
  );
  const workspace = await createWorkspace(page, 'Adaptive phone workspace');
  await createApplication(page, workspace, 'Adaptive phone', 'website');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Add to project' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add to project' });
  await dialog.getByRole('radio', { name: 'Mobile app', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const content = canvas.locator('[data-node-children="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });

  // A phone page spans the phone's width.
  await expect(
    sizes.getByRole('radio', { name: 'Phone (designed for)' }),
  ).toBeChecked();
  await expect(content).toHaveCSS('max-width', 'none');

  // On a tablet, its content keeps a centered 640 pixel column.
  await sizes.getByRole('radio', { name: 'Tablet' }).click();
  await expect(content).toHaveCSS('max-width', '640px');
  await expect(
    inspector.getByLabel('Content width', { exact: true }),
  ).toHaveValue('640');
  await inspector
    .getByRole('button', { name: 'Layout adapted for Tablet' })
    .click();
  await page.getByRole('menuitem', { name: 'Keep Phone values' }).click();
  await expect(content).toHaveCSS('max-width', 'none');
  await expect(
    inspector.getByLabel('Content width', { exact: true }),
  ).toHaveValue('0');
});

test('an element dragged past the content column stays where it was shown', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `content-drag-${crypto.randomUUID()}@example.test`,
    'Content drag owner',
  );
  const workspace = await createWorkspace(page, 'Content drag workspace');
  await createApplication(page, workspace, 'Content drag');
  await freePage(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const content = canvas.locator('[data-node-children="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const contentWidth = inspector.getByLabel('Content width', { exact: true });

  await contentWidth.fill('640');
  await contentWidth.press('Tab');
  await expect(content).toHaveCSS('max-width', '640px');
  await placeElement(page, 'Rectangle', 400, 70, 120, 80);
  const id = await selectedNodeId(page);
  const element = canvas.locator(`[data-element-id="${id}"]`);
  const preview = page.locator(`[data-drag-preview="${id}"]`);
  const start = (await element.boundingBox())!;

  // Dragged far into the page's right margin, it stops at the column's edge
  // while dragging and stays there once dropped.
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  const pageBox = (await canvas
    .locator('[data-element-id="root"]')
    .boundingBox())!;
  await page.mouse.move(pageBox.x + pageBox.width - 20, start.y + 40, {
    steps: 10,
  });
  const dragged = (await preview.boundingBox())!;
  await page.mouse.up();

  const column = (await content.boundingBox())!;
  await expect
    .poll(async () => {
      const box = (await element.boundingBox())!;

      return Math.round(box.x + box.width - (column.x + column.width));
    })
    .toBe(0);
  expect(
    Math.abs((await element.boundingBox())!.x - dragged.x),
  ).toBeLessThanOrEqual(1);
});
