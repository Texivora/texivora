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
