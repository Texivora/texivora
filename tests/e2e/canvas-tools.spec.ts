import { expect, type Locator, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageWidth,
  placeElement,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!;

  return box.x + box.width / 2;
}

test('adds and edits text in place, aligns, pins and switches frames', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `canvas-tools-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Canvas tools workspace');
  await createApplication(page, workspace, 'Canvas tools');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  // New pages start in the desktop frame.
  expect(await pageWidth(root)).toBe(1440);
  await expect(
    inspector.getByRole('combobox', { name: 'Page frame' }),
  ).toContainText('Desktop');

  // Double-clicking the page adds text and edits it where it lands.
  const rootBox = (await root.boundingBox())!;
  await page.mouse.dblclick(rootBox.x + 120, rootBox.y + 120);
  const editor = canvas.getByRole('textbox', { name: 'Edit text' });
  await expect(editor).toBeFocused();
  await page.keyboard.type('Hello there');
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  const text = canvas.locator('[data-element-type="text"]');
  await expect(text).toHaveText('Hello there');
  await expect(page.getByLabel('Text content')).toHaveValue('Hello there');

  // Double-clicking text edits it; clicking away finishes.
  await text.dblclick();
  await expect(editor).toBeFocused();
  await page.keyboard.type('Welcome');
  await inspector.getByLabel('Layer name').click();
  await expect(text).toHaveText('Welcome');
  // Keys typed while editing never reach canvas shortcuts.
  await text.dblclick();
  await page.keyboard.press('Backspace');
  await page.keyboard.type('Hi');
  await page.keyboard.press('Escape');
  await expect(text).toHaveText('Hi');

  // Resizing straight from the text editor keeps what was typed.
  await text.dblclick();
  // Moves past the selected text on every system; End only scrolls on a Mac.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type(' there');
  const handle = text.locator('[data-resize="se"]');
  const corner = (await handle.boundingBox())!;
  const widthBefore = (await text.boundingBox())!.width;
  await page.mouse.move(corner.x + 2, corner.y + 2);
  await page.mouse.down();
  await page.mouse.move(corner.x + 60, corner.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect(text).toHaveText('Hi there');
  await expect
    .poll(async () => (await text.boundingBox())!.width)
    .toBeGreaterThan(widthBefore + 30);
  // Back to how the rest of this test expects it.
  await inspector.getByLabel('Text content').fill('Hi');
  await inspector
    .getByRole('spinbutton', { name: 'Width', exact: true })
    .fill('240');
  await inspector
    .getByRole('spinbutton', { name: 'Width', exact: true })
    .press('Tab');
  await expect
    .poll(async () => (await text.boundingBox())!.width)
    .toBeCloseTo(widthBefore, 0);

  // Text lines up inside its own box, across and down.
  await inspector.getByRole('radio', { name: 'Center text' }).click();
  await inspector.getByRole('radio', { name: 'Text at bottom' }).click();
  await expect(
    inspector.getByRole('radio', { name: 'Text at bottom' }),
  ).toHaveAttribute('aria-checked', 'true');
  await expect(text).toHaveCSS('text-align', 'center');
  // The paragraph sits at the bottom of the text box.
  await expect
    .poll(() =>
      text.evaluate((element) => {
        const line = element.firstElementChild as HTMLElement;

        return (
          (element as HTMLElement).clientHeight -
          line.offsetTop -
          line.offsetHeight
        );
      }),
    )
    .toBeLessThan(1);

  // Arrow keys move between alignments and select them. The key is held as a
  // person would, since the radio group selects as focus arrives.
  await inspector.getByRole('radio', { name: 'Center text' }).focus();
  await page.keyboard.down('ArrowRight');
  await expect(
    inspector.getByRole('radio', { name: 'Align text right' }),
  ).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.up('ArrowRight');
  await expect(text).toHaveCSS('text-align', 'right');

  // The inspector never scrolls sideways.
  expect(
    await inspector.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  // Alignment from the inspector and from the keyboard. Centering pins the
  // element to the center, so it stays centered at every width.
  await inspector
    .getByRole('button', { name: 'Align horizontal centers', exact: true })
    .click();
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveValue(
    '0',
  );
  await expect(
    inspector.getByRole('combobox', { name: 'Pin horizontally' }),
  ).toHaveText('Center');
  await canvas.focus();
  await pressKeybinding(page, studioKeys.alignTop);
  await expect(inspector.getByLabel('Position Y', { exact: true })).toHaveValue(
    '0',
  );
  expect(Math.abs((await center(text)) - (await center(root)))).toBeLessThan(1);

  // A smaller frame keeps the pinned text centered.
  // Clicking the page's empty top-left corner selects the page itself.
  const pageBox = (await root.boundingBox())!;
  await page.mouse.click(pageBox.x + 20, pageBox.y + 20);
  await inspector.getByRole('combobox', { name: 'Page frame' }).click();
  await page.getByRole('option', { name: /^Phone/ }).click();
  await expect.poll(() => pageWidth(root)).toBe(393);
  expect(Math.abs((await center(text)) - (await center(root)))).toBeLessThan(1);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(text).toHaveText('Hi');
});

test('distributes three or more elements evenly', async ({ page }) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `distribute-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Distribute workspace');
  await createApplication(page, workspace, 'Distribute');
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const rootBox = (await root.boundingBox())!;
  const scale = rootBox.width / (await pageWidth(root));

  for (const x of [100, 500, 1000]) {
    await page.mouse.dblclick(rootBox.x + x * scale, rootBox.y + 200 * scale);
    await page.keyboard.press('Escape');
  }

  const texts = canvas.locator('[data-element-type="text"]');
  await expect(texts).toHaveCount(3);
  await texts.nth(0).click();
  await texts.nth(1).click({ modifiers: ['Shift'] });
  await texts.nth(2).click({ modifiers: ['Shift'] });
  await expect(
    page.getByRole('heading', { name: '3 elements selected' }),
  ).toBeVisible();
  await pressKeybinding(page, studioKeys.distributeHorizontal);
  // Gaps between the elements, in page pixels. Positions snap to half
  // pixels, so equal gaps can differ by up to one pixel.
  const gaps = await texts.evaluateAll((elements) => {
    const boxes = elements.map((element) => element.getBoundingClientRect());
    const scale =
      boxes[0]!.width / (elements[0] as HTMLElement).offsetWidth || 1;

    return boxes
      .slice(1)
      .map((box, index) => (box.left - boxes[index]!.right) / scale);
  });
  expect(Math.abs(gaps[0]! - gaps[1]!)).toBeLessThanOrEqual(1);
});

test('rotates, colors and removes borders, and selects all with a shortcut', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `canvas-style-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Canvas style workspace');
  await createApplication(page, workspace, 'Canvas style');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await placeElement(page, 'Rectangle', 100, 100, 200, 100);
  const shape = canvas.locator('[data-element-type="rectangle"]').last();

  // Typing a rotation turns the element around its center.
  await inspector.getByLabel('Rotation', { exact: true }).fill('45');
  await expect(shape).toHaveAttribute('style', /rotate\(45deg\)/);
  // Dragging the handle a quarter turn from the top to the right side.
  await inspector.getByLabel('Rotation', { exact: true }).fill('0');
  const handle = (await canvas
    .getByRole('button', { name: 'Rotate', exact: true })
    .boundingBox())!;
  const box = (await shape.boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.keyboard.down('Shift');
  await page.mouse.move(middle.x + 200, middle.y, { steps: 8 });
  await page.keyboard.up('Shift');
  await page.mouse.up();
  await expect(inspector.getByLabel('Rotation', { exact: true })).toHaveValue(
    '90',
  );

  // Colors come from the color picker.
  await inspector
    .getByRole('button', { name: 'Fill color', exact: true })
    .click();
  await page.getByLabel('Hex value', { exact: true }).fill('#ff0000');
  await page.keyboard.press('Escape');
  await expect(shape).toHaveCSS('background-color', 'rgb(255, 0, 0)');

  // A border can be taken off again.
  await inspector.getByLabel('Border width', { exact: true }).fill('4');
  // Computed widths follow the canvas zoom, so check the style itself.
  await expect(shape).toHaveAttribute('style', /border-width: 4px/);
  // Dragging across a number changes it.
  const width = inspector.getByLabel('Border width', { exact: true });
  const field = (await width.boundingBox())!;
  const start = { x: field.x + 20, y: field.y + field.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 30, start.y, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await width.inputValue()))
    .toBeGreaterThan(4);
  await inspector.getByRole('button', { name: 'Border color token' }).click();
  await page.getByRole('menuitem', { name: 'Remove border' }).click();
  await expect(shape).not.toHaveAttribute('style', /border-width/);

  // Select all takes every element on the page.
  await placeElement(page, 'Circle', 500, 100, 100, 100);
  await canvas.focus();
  await pressKeybinding(page, studioKeys.selectAll);
  await expect(
    page.getByRole('heading', { name: '2 elements selected' }),
  ).toBeVisible();
});
