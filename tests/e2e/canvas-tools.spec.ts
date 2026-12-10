import { expect, type Locator, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  pageWidth,
} from './helpers';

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
  await page.keyboard.press('Control+b');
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

  // Text lines up inside its own box, across and down.
  await inspector.getByRole('button', { name: 'Center text' }).click();
  await inspector.getByRole('button', { name: 'Text at bottom' }).click();
  await expect(
    inspector.getByRole('button', { name: 'Text at bottom' }),
  ).toHaveAttribute('aria-pressed', 'true');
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

  // The inspector never scrolls sideways.
  expect(
    await inspector.evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  // Alignment from the inspector and from the keyboard.
  await inspector
    .getByRole('button', { name: 'Align horizontal centers', exact: true })
    .click();
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveValue(
    '600',
  );
  await canvas.focus();
  await page.keyboard.press('Alt+w');
  await expect(inspector.getByLabel('Position Y', { exact: true })).toHaveValue(
    '0',
  );

  // Pinning to the center keeps the element where it is.
  await inspector.getByRole('combobox', { name: 'Pin horizontally' }).click();
  await page.getByRole('option', { name: 'Center', exact: true }).click();
  await expect(inspector.getByLabel('Position X', { exact: true })).toHaveValue(
    '0',
  );
  expect(Math.abs((await center(text)) - (await center(root)))).toBeLessThan(1);

  // A smaller frame keeps the pinned text centered.
  await page.mouse.click(rootBox.x + 20, rootBox.y + rootBox.height - 20);
  await inspector.getByRole('combobox', { name: 'Page frame' }).click();
  await page.getByRole('option', { name: /^Phone/ }).click();
  await expect.poll(() => pageWidth(root)).toBe(393);
  expect(Math.abs((await center(text)) - (await center(root)))).toBeLessThan(1);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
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
  await page.keyboard.press('Control+b');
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
  await page.keyboard.press('Alt+Shift+h');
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
