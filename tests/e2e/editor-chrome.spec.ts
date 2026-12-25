import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageAction,
  placeElement,
  selectedNodeId,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('draw, drag and resize positioned shapes with units, hotkeys and quick properties @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `canvas-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Canvas workspace');
  await createApplication(page, workspace, 'Canvas project');
  await freePage(page);
  // Measured with the full canvas width, as the project sidebar is not tested here.
  await pressKeybinding(page, studioKeys.sidebar);
  await page
    .getByRole('combobox', { name: 'Canvas zoom', exact: true })
    .click();
  await page.getByRole('option', { name: '75%', exact: true }).click();
  const header = page.locator('main header');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await expect(header).toHaveCount(1);
  await expect(header.getByRole('button').last()).toHaveAccessibleName(
    'Project actions',
  );
  await expect(
    page.locator('[data-slot="sidebar"]').filter({ has: inspector }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('toolbar', { name: 'Canvas tools' })
      .getByRole('button', { name: 'Button', exact: true }),
  ).toHaveCount(0);
  await placeElement(page, 'Rectangle', 70, 80, 200, 120);
  const id = await selectedNodeId(page);
  const shape = canvas.locator(`[data-element-id="${id}"]`);
  await expect(page.getByLabel('Position X', { exact: true })).toHaveValue(
    '70',
  );
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('200');
  expect(
    (await page.getByLabel('Width', { exact: true }).boundingBox())!.width,
  ).toBeGreaterThan(35);
  const box = await shape.boundingBox();
  await page.mouse.move(box!.x + 20, box!.y + 20);
  await page.mouse.down();
  await page.mouse.move(box!.x + 80, box!.y + 50, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByLabel('Position X', { exact: true })).toHaveValue(
    '150',
  );
  await expect(page.getByLabel('Position Y', { exact: true })).toHaveValue(
    '120',
  );
  const handle = await page
    .getByRole('button', { name: 'Resize se', exact: true })
    .boundingBox();
  await page.mouse.move(handle!.x + 4, handle!.y + 4);
  await page.mouse.down();
  await page.mouse.move(handle!.x + 34, handle!.y + 19, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('240');
  await expect(page.getByLabel('Height', { exact: true })).toHaveValue('140');
  // Gap and padding belong to stacks.
  await page.getByRole('radio', { name: 'Vertical', exact: true }).click();
  await page.getByLabel('Gap', { exact: true }).fill('216');
  await page.getByLabel('Padding', { exact: true }).fill('7');
  await expect(shape.locator(':scope > [data-node-children]')).toHaveCSS(
    'gap',
    '216px',
  );
  await page.getByLabel('Shape text').fill('Custom shape');
  await page.getByLabel('Shape text').press('r');
  await expect(
    page.getByRole('button', { name: 'Rectangle', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page.getByLabel('Shape text').fill('Custom shape');
  await page.getByLabel('Shape text').blur();
  await pressKeybinding(page, studioKeys.inspector);
  await expect(inspector).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  const floating = page.getByRole('dialog', { name: 'Element properties' });
  await floating.getByLabel('Padding', { exact: true }).fill('11');
  await page.keyboard.press('Escape');
  await pressKeybinding(page, studioKeys.inspector);
  await expect(inspector).toBeVisible();
  // Back to free placement, so a dropped circle keeps where it lands.
  await page.getByRole('radio', { name: 'Free position', exact: true }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.keyboard.press('o');
  await expect(
    page.getByRole('button', { name: 'Circle', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const root = await canvas.locator('[data-element-id="root"]').boundingBox();
  await page.mouse.move(root!.x + 310, root!.y + 60);
  await page.mouse.down();
  await page.mouse.move(root!.x + 370, root!.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('80');
  await expect(page.getByLabel('Height', { exact: true })).toHaveValue('80');
  const circle = canvas.locator('[data-element-type="circle"]');
  const circleBox = await circle.boundingBox();
  await page.mouse.move(circleBox!.x + 30, circleBox!.y + 30);
  await page.mouse.down();
  await page.mouse.move(root!.x + 250 * 0.75, root!.y + 180 * 0.75, {
    steps: 5,
  });
  await page.mouse.up();
  await expect(
    shape.locator(
      ':scope > [data-node-children] > [data-element-type="circle"]',
    ),
  ).toHaveCount(1);
  const position = await page
    .getByLabel('Position X', { exact: true })
    .inputValue();
  const nested = await circle.boundingBox();
  await page.mouse.move(nested!.x + 20, nested!.y + 20);
  await page.mouse.down();
  await page.mouse.move(nested!.x + 50, nested!.y + 50, { steps: 3 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByLabel('Position X', { exact: true })).toHaveValue(
    position,
  );
  await header.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
  await expect(canvas.getByText('Custom shape', { exact: true })).toBeVisible();
  await expect(shape).toHaveCSS('left', '150px');
  await expect(shape).toHaveCSS('width', '240px');
  await shape.click({ position: { x: 5, y: 5 } });
  await page.getByLabel('Shape text').fill('Unsaved canvas text');
  await page.getByLabel('Shape text').blur();
  const canvasElement = await canvas.elementHandle();
  const backgroundUrl = page.url();
  await pageAction(page, 'Manage project');
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toMatch(/^\/settings\/applications\/[0-9a-f-]+$/);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(backgroundUrl);
  expect(await canvasElement?.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  await expect(page.getByLabel('Shape text')).toHaveValue(
    'Unsaved canvas text',
  );
  await header.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
  await expect(
    page.getByRole('combobox', { name: 'Canvas zoom', exact: true }),
  ).toContainText('75%');
  // The builder is not offered on phones.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByText("The builder doesn't work on mobile", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Page canvas', { exact: true })).toHaveCount(0);
  const mobileNotice = page.getByRole('main', {
    name: 'Builder unavailable on mobile',
  });
  await expect(mobileNotice).toHaveCSS('width', '390px');
  await expect(mobileNotice).toHaveCSS('height', '844px');
  await expect(page.getByRole('banner', { name: 'Studio header' })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole('complementary', { name: 'Studio tools' }),
  ).toHaveCount(0);
  await expect(page.getByRole('form', { name: 'Page editor' })).toHaveCount(0);
  await pressKeybinding(page, studioKeys.search);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await waitForHydration(page);
  await expect(mobileNotice).toBeVisible();
  await expect(page.getByRole('banner', { name: 'Studio header' })).toHaveCount(
    0,
  );
  await expect(page.getByRole('form', { name: 'Page editor' })).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
});
