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
