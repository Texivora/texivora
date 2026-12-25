import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageWidth,
  placeElement,
  showProjectTools,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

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
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  // Drawing starts on empty page, so both land beside each other; the circle
  // is the bottom shape.
  await placeElement(page, 'Circle', 200, 70, 100, 100);

  for (const [name, value] of [
    ['Position X', '200'],
    ['Position Y', '70'],
    ['Width', '100'],
    ['Height', '100'],
  ]) {
    await inspector.getByRole('spinbutton', { name, exact: true }).fill(value!);
    await inspector.getByRole('spinbutton', { name, exact: true }).press('Tab');
  }

  await placeElement(page, 'Rectangle', 60, 70, 200, 100);

  // Set exact operands after drawing: snapping tolerance depends on canvas zoom.
  for (const [name, value] of [
    ['Position X', '60'],
    ['Position Y', '70'],
    ['Width', '200'],
    ['Height', '100'],
  ]) {
    await inspector.getByRole('spinbutton', { name, exact: true }).fill(value!);
    await inspector.getByRole('spinbutton', { name, exact: true }).press('Tab');
  }

  const rootBox = (await root.boundingBox())!;
  const scale = rootBox.width / (await pageWidth(root));
  await page.mouse.click(rootBox.x + 80 * scale, rootBox.y + 120 * scale);
  await page.keyboard.down('Shift');
  // Clicked beside the rectangle, clear of its action bar.
  await page.mouse.click(rootBox.x + 267 * scale, rootBox.y + 120 * scale);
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
  // The box fits what is left of the circle right of the rectangle, 98
  // tall where it is cut 10 pixels past its center, and
  // the shapes it was made from neither show nor take clicks.
  const geometry = () =>
    shape.evaluate((element) => {
      const box = element as HTMLElement;

      return [box.offsetLeft, box.offsetTop, box.offsetWidth, box.offsetHeight];
    });
  await expect.poll(geometry).toEqual([260, 71, 40, 98]);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCSS(
    'pointer-events',
    'none',
  );
  await showProjectTools(page);
  const tree = page.getByRole('tree', { name: 'Page layers' });
  await expect(
    tree.getByRole('treeitem', { name: 'Subtract', exact: true }),
  ).toBeVisible();
  await expect(
    inspector.getByRole('combobox', { name: 'Shape operation' }),
  ).toContainText('Subtract');

  // Changes less than half a second apart undo together, so the move below
  // must not join the combine's history step on a fast machine.
  await page.waitForTimeout(600);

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
  await pressKeybinding(page, studioKeys.undo);
  await expect.poll(left).toBe(before);
  await pressKeybinding(page, studioKeys.redo);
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

  const union = canvas.locator('[data-element-shape="union"]');
  const width = inspector.getByRole('spinbutton', {
    name: 'Width',
    exact: true,
  });
  const originalWidth = Number(await width.inputValue());
  const originalCircleWidth = await part.evaluate(
    (element) => (element as HTMLElement).offsetWidth,
  );
  const originalPath = await union
    .locator('[data-shape-outline] path')
    .getAttribute('d');
  await width.fill(String(originalWidth * 2));
  await width.press('Tab');
  await expect
    .poll(() =>
      part.evaluate((element) => (element as HTMLElement).offsetWidth),
    )
    .toBeCloseTo(originalCircleWidth * 2, 0);
  await expect(union.locator('[data-shape-outline] path')).not.toHaveAttribute(
    'd',
    originalPath!,
  );

  // Handle resizing scales the operands during the gesture and after committing.
  const handle = union.locator('[data-resize="se"]');
  const handleBox = (await handle.boundingBox())!;
  const widthBeforeDrag = await part.evaluate(
    (element) => (element as HTMLElement).offsetWidth,
  );
  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(handleBox.x + 60, handleBox.y + 30, { steps: 8 });
  await expect
    .poll(() =>
      part.evaluate((element) => (element as HTMLElement).offsetWidth),
    )
    .toBeGreaterThan(widthBeforeDrag + 5);
  await page.mouse.up();
  await expect
    .poll(() =>
      part.evaluate((element) => (element as HTMLElement).offsetWidth),
    )
    .toBeGreaterThan(widthBeforeDrag + 5);
  const resizedCircleWidth = await part.evaluate(
    (element) => (element as HTMLElement).offsetWidth,
  );

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.locator('[data-element-shape="union"]')).toHaveCount(1);
  await expect
    .poll(() =>
      part.evaluate((element) => (element as HTMLElement).offsetWidth),
    )
    .toBe(resizedCircleWidth);

  await showProjectTools(page);
  await tree
    .getByRole('treeitem', { name: 'Union', exact: true })
    .getByRole('button', { name: 'Union', exact: true })
    .click();
  await pressKeybinding(page, 'Mod+Shift+G');
  await expect(canvas.locator('[data-element-shape]')).toHaveCount(0);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
});

test('combines combined shapes into one outline', async ({ page }) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `nested-shapes-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Nested shapes workspace');
  await createApplication(page, workspace, 'Nested shapes');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });

  // Each drawing starts on empty page, so all four land on the page.
  await placeElement(page, 'Rectangle', 200, 150, 100, 80);
  await placeElement(page, 'Rectangle', 170, 120, 100, 80);
  await placeElement(page, 'Circle', 70, 180, 80, 80);
  await placeElement(page, 'Rectangle', 60, 70, 300, 200);
  await showProjectTools(page);
  const tree = page.getByRole('tree', { name: 'Page layers' });
  const top = (label: string) =>
    tree
      .locator(`:scope > [role="treeitem"][aria-label="${label}"]`)
      .locator(':scope > div:not([role="group"]) button:not([aria-label])');
  const combine = (name: string) =>
    page
      .getByRole('button', { name: `${name} selection`, exact: true })
      .click();

  // The big rectangle joined with the circle.
  await top('rectangle').first().click();
  await top('circle').click({ modifiers: ['Shift'] });
  await combine('Union');
  await expect(canvas.locator('[data-element-shape="union"]')).toHaveCount(1);
  // The two other rectangles, kept where they overlap.
  await showProjectTools(page);
  await top('rectangle').first().click();
  await top('rectangle')
    .last()
    .click({ modifiers: ['Shift'] });
  await combine('Intersect');
  await expect(canvas.locator('[data-element-shape="intersect"]')).toHaveCount(
    1,
  );

  // Then one combined shape cut from the other.
  await showProjectTools(page);
  await top('Union').click();
  await top('Intersect').click({ modifiers: ['Shift'] });
  await combine('Subtract');
  await expect(canvas.locator('[data-element-shape]')).toHaveCount(3);
  // Only the outermost shape is painted, so the cut shows.
  await expect(canvas.locator('[data-shape-outline]')).toHaveCount(1);
  await expect(top('Subtract')).toHaveCount(1);
});
