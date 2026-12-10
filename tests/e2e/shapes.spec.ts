import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  pageWidth,
  placeElement,
  showProjectTools,
} from './helpers';

test('combines shapes into one outline and splits them again', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `shapes-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Shapes workspace');
  await createApplication(page, workspace, 'Shapes');
  await page.keyboard.press('Control+b');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  // Drawing starts on empty page, so both land beside each other; the circle
  // is the bottom shape.
  await placeElement(page, 'Circle', 200, 70, 100, 100);
  await placeElement(page, 'Rectangle', 60, 70, 200, 100);
  const rootBox = (await root.boundingBox())!;
  const scale = rootBox.width / (await pageWidth(root));
  await page.mouse.click(rootBox.x + 80 * scale, rootBox.y + 120 * scale);
  await page.keyboard.down('Shift');
  await page.mouse.click(rootBox.x + 290 * scale, rootBox.y + 120 * scale);
  await page.keyboard.up('Shift');
  await expect(
    page.getByRole('heading', { name: '2 elements selected' }),
  ).toBeVisible();

  await page.mouse.click(rootBox.x + 80 * scale, rootBox.y + 120 * scale, {
    button: 'right',
  });
  await page.getByRole('menuitem', { name: 'Subtract selection' }).click();
  const shape = canvas.locator('[data-element-shape="subtract"]');
  await expect(shape).toHaveCount(1);
  await expect(shape.locator('[data-shape-outline] path')).toHaveAttribute(
    'd',
    /^M.+c/,
  );
  await showProjectTools(page);
  const tree = page.getByRole('tree', { name: 'Page layers' });
  await expect(
    tree.getByRole('treeitem', { name: 'Subtract', exact: true }),
  ).toBeVisible();
  await expect(
    inspector.getByRole('combobox', { name: 'Shape operation' }),
  ).toContainText('Subtract');

  // Dragging from a shape inside moves the whole combined shape.
  const left = () =>
    shape.evaluate((element) => (element as HTMLElement).offsetLeft);
  const before = await left();
  const part = canvas.locator('[data-element-type="circle"]');
  const partBefore = await part.evaluate(
    (element) => (element as HTMLElement).offsetLeft,
  );
  const circle = (await part.boundingBox())!;
  const start = {
    x: circle.x + circle.width * 0.9,
    y: circle.y + circle.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 100 * scale, start.y + 100 * scale, {
    steps: 8,
  });
  await page.mouse.up();
  await expect.poll(left).toBeGreaterThan(before + 20);
  const moved = await left();
  expect(
    await part.evaluate((element) => (element as HTMLElement).offsetLeft),
  ).toBe(partBefore);

  // Undo puts it back, and redo moves it again.
  await page.keyboard.press('Control+z');
  await expect.poll(left).toBe(before);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(left).toBe(moved);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(canvas.locator('[data-element-shape]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(shape).toHaveCount(1);
  await page
    .getByRole('treeitem', { name: 'Subtract', exact: true })
    .getByRole('button', { name: 'Subtract', exact: true })
    .click();

  await inspector.getByRole('combobox', { name: 'Shape operation' }).click();
  await page.getByRole('option', { name: 'Union' }).click();
  await expect(canvas.locator('[data-element-shape="union"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await expect(canvas.locator('[data-element-shape="union"]')).toHaveCount(1);

  await showProjectTools(page);
  await tree
    .getByRole('treeitem', { name: 'Union', exact: true })
    .getByRole('button', { name: 'Union', exact: true })
    .click();
  await page.keyboard.press('Control+Shift+g');
  await expect(canvas.locator('[data-element-shape]')).toHaveCount(0);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
});
