import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('edits text in place and keeps it through a resize and a reload', async ({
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
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(text).toHaveText('Hi there');
});
