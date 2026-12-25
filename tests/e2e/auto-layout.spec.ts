import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  freePage,
  placeElement,
  selectedNodeId,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

/** The IDs of a container's children, in the order they are drawn. */
async function childOrder(canvas: Locator, id: string) {
  return canvas
    .locator(`[data-node-children="${id}"] > [data-element-id]`)
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-element-id')),
    );
}

/** Drags an element by its middle to a point, in screen pixels. */
async function drag(page: Page, element: Locator, x: number, y: number) {
  const box = (await element.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 10 });
  await page.mouse.up();
}

test('drags elements into and within a stack without freeing it', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `auto-layout-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const workspace = await createWorkspace(page, 'Auto layout workspace');
  await createApplication(page, workspace, 'Auto layout');
  // A new page stacks its content vertically.
  await expect(
    page
      .getByRole('complementary', { name: 'Element inspector', exact: true })
      .getByRole('radio', { name: 'Vertical', exact: true }),
  ).toBeChecked();
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  // A card that stacks its children vertically, holding three boxes.
  await placeElement(page, 'Rectangle', 60, 70, 400, 500);
  const cardId = (await selectedNodeId(page))!;
  await inspector.getByRole('radio', { name: 'Vertical' }).click();
  const children: string[] = [];

  for (const y of [100, 200, 300]) {
    await placeElement(page, 'Rectangle', 100, y, 200, 60);
    children.push((await selectedNodeId(page))!);
  }

  await expect.poll(() => childOrder(canvas, cardId)).toEqual(children);
  const [first, second, third] = children.map((id) =>
    canvas.locator(`[data-element-id="${id}"]`),
  );

  // Dragging the last box to the first one's top edge shows where it lands
  // in the stack, follows the pointer, and reorders the stack.
  const top = (await first!.boundingBox())!;
  const lowest = (await third!.boundingBox())!;
  const insertion = canvas.locator(
    `[data-node-children="${cardId}"] > [data-insertion-line]`,
  );
  await page.mouse.move(
    lowest.x + lowest.width / 2,
    lowest.y + lowest.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(top.x + top.width / 2, top.y + top.height + 30, {
    steps: 10,
  });
  await expect(insertion).toBeVisible();
  const between = (await insertion.boundingBox())!.y;
  await page.mouse.move(top.x + top.width / 2, top.y + 5, { steps: 5 });
  await expect
    .poll(async () => (await insertion.boundingBox())?.y)
    .toBeLessThan(between - 10);
  await expect(page.locator('[data-alignment-guide]')).toHaveCount(0);
  await page.mouse.up();
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([children[2], children[0], children[1]]);

  // A box drawn on the page moves into the stack and flows there.
  await placeElement(page, 'Rectangle', 700, 100, 150, 60);
  const looseId = (await selectedNodeId(page))!;
  const loose = canvas.locator(`[data-element-id="${looseId}"]`);
  const below = (await second!.boundingBox())!;
  await drag(
    page,
    loose,
    below.x + below.width / 2,
    below.y + below.height - 5,
  );
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([children[2], children[0], children[1], looseId]);
  await expect(loose).toHaveCSS('position', 'relative');

  // The card is still a vertical stack, and its boxes still flow.
  const card = canvas.locator(`[data-element-id="${cardId}"]`);
  const cardBox = (await card.boundingBox())!;
  await card.click({
    position: { x: cardBox.width - 10, y: cardBox.height - 10 },
  });
  await expect.poll(() => selectedNodeId(page)).toBe(cardId);
  await expect(
    inspector.getByRole('radio', { name: 'Vertical' }),
  ).toHaveAttribute('aria-checked', 'true');

  for (const element of [first, second, third]) {
    await expect(element!).toHaveCSS('position', 'relative');
  }
});

test('lays out a stack from the inspector and keeps fill while resizing', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `stack-inspector-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const workspace = await createWorkspace(page, 'Stack inspector workspace');
  await createApplication(page, workspace, 'Stack inspector');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  await placeElement(page, 'Rectangle', 60, 70, 400, 500);
  const cardId = (await selectedNodeId(page))!;
  const content = canvas.locator(`[data-node-children="${cardId}"]`);

  // Free containers show only their direction.
  await expect(inspector.getByRole('switch', { name: 'Wrap' })).toHaveCount(0);
  await expect(inspector.getByLabel('Padding', { exact: true })).toHaveCount(0);
  await inspector.getByRole('radio', { name: 'Vertical' }).click();

  // The grid reads as the page does: bottom right is bottom right.
  await inspector.getByRole('button', { name: 'Align bottom right' }).click();
  // Browsers report flex-end by other names, such as flow-end.
  await expect(content).toHaveCSS('justify-content', /end$/);
  await expect(content).toHaveCSS('align-items', /end$/);
  await expect(
    inspector.getByRole('button', { name: 'Align bottom right' }),
  ).toHaveAttribute('aria-pressed', 'true');

  await inspector.getByRole('switch', { name: 'Space between' }).click();
  await expect(content).toHaveCSS('justify-content', 'space-between');
  await inspector.getByRole('button', { name: 'Align top center' }).click();
  await expect(content).toHaveCSS('align-items', 'center');
  await expect(content).toHaveCSS('justify-content', 'space-between');

  await inspector.getByRole('switch', { name: 'Stretch children' }).click();
  await expect(content).toHaveCSS('align-items', 'stretch');

  // Padding per side.
  await inspector.getByLabel('Padding', { exact: true }).fill('12');
  await expect(content).toHaveCSS('padding-top', '12px');
  await inspector.getByRole('button', { name: 'Padding per side' }).click();
  await inspector.getByLabel('Padding left', { exact: true }).fill('40');
  await expect(content).toHaveCSS('padding-left', '40px');
  await expect(content).toHaveCSS('padding-right', '12px');
  // Hovering the selected stack shades its padding on every side.
  await canvas.locator(`[data-element-id="${cardId}"]`).hover();
  const padding = content.locator('[data-spacing="padding"]');
  await expect(padding).toHaveCount(4);
  await expect(padding.first()).toBeVisible();

  // Wrapping is for horizontal stacks.
  await expect(inspector.getByRole('switch', { name: 'Wrap' })).toHaveCount(0);
  await inspector.getByRole('radio', { name: 'Horizontal' }).click();
  await inspector.getByRole('switch', { name: 'Wrap' }).click();
  await expect(content).toHaveCSS('flex-wrap', 'wrap');
  await inspector.getByRole('radio', { name: 'Vertical' }).click();
  await inspector.getByRole('switch', { name: 'Stretch children' }).click();

  // A child that fills the stack's width keeps filling it when only its
  // height is resized.
  await placeElement(page, 'Rectangle', 100, 100, 200, 60);
  const childId = (await selectedNodeId(page))!;
  const child = canvas.locator(`[data-element-id="${childId}"]`);
  await inspector.getByRole('combobox', { name: 'Width unit' }).click();
  await page.getByRole('option', { name: 'Fill', exact: true }).click();
  await expect(
    inspector.getByRole('combobox', { name: 'Width unit' }),
  ).toContainText('Fill');
  const handle = child.locator('[data-resize="s"]');
  const edge = (await handle.boundingBox())!;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect(
    inspector.getByRole('combobox', { name: 'Width unit' }),
  ).toContainText('Fill');
  await expect(
    inspector.getByRole('combobox', { name: 'Height unit' }),
  ).toContainText('px');

  // Circles have no content to hug, and nothing in a free container fills.
  await placeElement(page, 'Circle', 700, 100, 100, 100);
  await inspector.getByRole('combobox', { name: 'Width unit' }).click();
  await expect(page.getByRole('option', { name: 'Fill' })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Hug' })).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('takes a stack child out of flow and pins it to a corner', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `stack-absolute-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const workspace = await createWorkspace(page, 'Stack absolute workspace');
  await createApplication(page, workspace, 'Stack absolute');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  await placeElement(page, 'Rectangle', 60, 70, 400, 300);
  const cardId = (await selectedNodeId(page))!;
  await inspector.getByRole('radio', { name: 'Vertical' }).click();
  await placeElement(page, 'Rectangle', 100, 100, 60, 40);
  const badgeId = (await selectedNodeId(page))!;
  // New elements fill a vertical stack's width; a badge is narrow.
  await inspector.getByRole('combobox', { name: 'Width unit' }).click();
  await page.getByRole('option', { name: 'px', exact: true }).click();
  await inspector
    .getByRole('spinbutton', { name: 'Width', exact: true })
    .fill('60');
  await placeElement(page, 'Rectangle', 100, 200, 200, 60);
  const bodyId = (await selectedNodeId(page))!;
  const card = canvas.locator(`[data-element-id="${cardId}"]`);
  const badge = canvas.locator(`[data-element-id="${badgeId}"]`);
  const body = canvas.locator(`[data-element-id="${bodyId}"]`);
  const bodyTop = (await body.boundingBox())!.y;

  // Taking the badge out of flow leaves it where it was; the body moves up.
  await badge.click();
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveCount(
    0,
  );
  await inspector.getByRole('switch', { name: 'Absolute position' }).click();
  await expect(badge).toHaveCSS('position', 'absolute');
  await expect
    .poll(async () => (await body.boundingBox())!.y)
    .toBeLessThan(bodyTop - 20);
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveValue(
    '0',
  );

  // Pinned right, it follows the card's right edge as the card grows.
  await inspector.getByRole('combobox', { name: 'Pin horizontally' }).click();
  await page.getByRole('option', { name: 'Right', exact: true }).click();
  const gap = async () =>
    (await card.boundingBox())!.x +
    (await card.boundingBox())!.width -
    ((await badge.boundingBox())!.x + (await badge.boundingBox())!.width);
  const before = await gap();
  await card.click({ position: { x: 5, y: 290 * 0.5 } });
  await expect.poll(() => selectedNodeId(page)).toBe(cardId);
  await inspector
    .getByRole('spinbutton', { name: 'Width', exact: true })
    .fill('600');
  await inspector
    .getByRole('spinbutton', { name: 'Width', exact: true })
    .press('Tab');
  await expect.poll(gap).toBeCloseTo(before, 0);

  // Back in flow, it takes its place in the stack again. The body now sits
  // over it, so it is chosen from the keyboard.
  await badge.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => selectedNodeId(page)).toBe(badgeId);
  await inspector.getByRole('switch', { name: 'Absolute position' }).click();
  await expect(badge).toHaveCSS('position', 'relative');
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveCount(
    0,
  );
});

test('stacks a free container in page order and draws into the gap', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `stack-order-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const workspace = await createWorkspace(page, 'Stack order workspace');
  await createApplication(page, workspace, 'Stack order');
  await freePage(page);
  await pressKeybinding(page, studioKeys.sidebar);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  await placeElement(page, 'Rectangle', 60, 70, 400, 500);
  const cardId = (await selectedNodeId(page))!;
  // Drawn bottom first, then top.
  await placeElement(page, 'Rectangle', 100, 300, 200, 60);
  const lowerId = (await selectedNodeId(page))!;
  await placeElement(page, 'Rectangle', 100, 100, 200, 60);
  const upperId = (await selectedNodeId(page))!;
  const card = canvas.locator(`[data-element-id="${cardId}"]`);
  const cardBox = (await card.boundingBox())!;
  await card.click({
    position: { x: cardBox.width - 10, y: cardBox.height - 10 },
  });
  await inspector.getByRole('radio', { name: 'Vertical' }).click();
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([upperId, lowerId]);
  // A gap leaves room to draw between them on the card itself.
  await inspector.getByLabel('Gap', { exact: true }).fill('80');
  // Hovering the selected stack shades the gap between its children.
  await card.hover({
    position: { x: cardBox.width - 10, y: cardBox.height - 10 },
  });
  await expect(card.locator('[data-spacing="gap"]')).toBeVisible();
  await expect(card.locator('[data-spacing="gap"]')).toHaveCount(1);

  // Drawing between the two inserts there, filling the stack's width.
  const upper = (await canvas
    .locator(`[data-element-id="${upperId}"]`)
    .boundingBox())!;
  const lower = (await canvas
    .locator(`[data-element-id="${lowerId}"]`)
    .boundingBox())!;
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await page.mouse.click(upper.x + 20, (upper.y + upper.height + lower.y) / 2);
  await expect.poll(() => selectedNodeId(page)).not.toBe(upperId);
  const drawnId = (await selectedNodeId(page))!;
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([upperId, drawnId, lowerId]);
  await expect(
    inspector.getByRole('combobox', { name: 'Width unit' }),
  ).toContainText('Fill');
  await expect
    .poll(
      async () =>
        (await canvas.locator(`[data-element-id="${drawnId}"]`).boundingBox())!
          .width,
    )
    .toBeCloseTo(
      (await canvas.locator(`[data-node-children="${cardId}"]`).boundingBox())!
        .width,
      0,
    );

  // The arrow keys along the stack move the new box; across it, nothing.
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([upperId, lowerId, drawnId]);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect
    .poll(() => childOrder(canvas, cardId))
    .toEqual([drawnId, upperId, lowerId]);

  // Stretching the stack makes a fixed-width child fill across it.
  await card.click({
    position: { x: cardBox.width - 10, y: cardBox.height - 10 },
  });
  await expect.poll(() => selectedNodeId(page)).toBe(cardId);
  await inspector.getByRole('switch', { name: 'Stretch children' }).click();
  const across = (await canvas
    .locator(`[data-node-children="${cardId}"]`)
    .boundingBox())!.width;
  await expect
    .poll(
      async () =>
        (await canvas.locator(`[data-element-id="${upperId}"]`).boundingBox())!
          .width,
    )
    .toBeCloseTo(across, 0);
});
