import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  pageAction,
  placeElement,
  waitForHydration,
} from './helpers';

test('draw, drag and resize positioned shapes with units, hotkeys and quick properties', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `canvas-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Canvas workspace');
  await createApplication(page, workspace, 'Canvas project');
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
  const id = new URL(page.url()).searchParams.get('node');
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
  await page.getByLabel('Gap', { exact: true }).fill('13.5');
  await page.getByRole('combobox', { name: 'Gap unit', exact: true }).click();
  await page.getByRole('option', { name: 'rem', exact: true }).click();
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
  await page.keyboard.press('Control+Alt+b');
  await expect(inspector).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  const floating = page.getByRole('dialog', { name: 'Element properties' });
  await floating.getByLabel('Padding', { exact: true }).fill('11');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Alt+b');
  await expect(inspector).toBeVisible();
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
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
  await expect(canvas.getByText('Custom shape', { exact: true })).toBeVisible();
  await expect(shape).toHaveCSS('left', '150px');
  await expect(shape).toHaveCSS('width', '240px');
  await pageAction(page, 'Manage project');
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toHaveCount(0);
  await expect(canvas.locator('[data-element-type="circle"]')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('positioned-canvas.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Collapse inspector', exact: true })
    .click();
  await expect(
    page.getByRole('toolbar', { name: 'Canvas tools' }),
  ).toBeInViewport();
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  await expect(floating).toBeInViewport();
  const mobile = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });

  try {
    const touch = await mobile.newPage();
    const url = new URL(page.url());
    await touch.goto(`${url.origin}${url.pathname}?inspector=closed&zoom=0.25`);
    await waitForHydration(touch);
    const touchCanvas = touch.getByLabel('Page canvas', { exact: true });
    const source = await touchCanvas
      .locator('[data-element-type="circle"]')
      .boundingBox();
    const board = await touchCanvas
      .locator('[data-element-id="root"]')
      .boundingBox();
    const input = await mobile.newCDPSession(touch);
    await input.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: source!.x + 8, y: source!.y + 8 }],
    });

    for (let step = 1; step <= 5; step++) {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: source!.x + 8 + ((board!.x + 180 - source!.x - 8) * step) / 5,
            y: source!.y + 8 + ((board!.y + 80 - source!.y - 8) * step) / 5,
          },
        ],
      });
    }

    await input.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(
      touchCanvas.locator(
        '[data-node-children="root"] > [data-element-type="circle"]',
      ),
    ).toHaveCount(1);
  } finally {
    await mobile.close();
  }
});

test('Page, Overview and Split view preserve URL state and protect drafts', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `views-${crypto.randomUUID()}@example.test`,
    'Views owner',
  );
  const workspace = await createWorkspace(page, 'Views workspace');
  await createApplication(page, workspace, 'Views project');
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Home content');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add page', exact: true }).click();
  await page.getByLabel('New page name', { exact: true }).fill('About');
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About',
  );
  await page.getByRole('radio', { name: 'Overview', exact: true }).click();
  await expect(
    page.getByRole('region', { name: 'Page board Home', exact: true }),
  ).toContainText('Home content');
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  await page
    .getByRole('button', { name: 'Choose visible pages', exact: true })
    .click();
  await page
    .getByRole('menuitemcheckbox', { name: 'Home', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('region', { name: 'Page board Home', exact: true }),
  ).toBeAttached();
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('radio', { name: 'Split view', exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole('region', { name: 'Page board Home', exact: true }),
  ).toBeAttached();
  await page.getByLabel('Page name', { exact: true }).fill('Unsaved About');
  await page.getByRole('link', { name: 'Open Home', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText(
    'Discard unsaved page changes?',
  );
  await page.getByRole('button', { name: 'Stay', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open Home', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await expect(
    page.getByRole('region', { name: 'Page board Unsaved About', exact: true }),
  ).toBeAttached();
  await page.getByRole('radio', { name: 'Page', exact: true }).click();
  await expect(page.getByRole('region', { name: /Page board/ })).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole('radio', { name: 'Split view', exact: true }),
  ).toBeChecked();
  await page.screenshot({
    path: testInfo.outputPath('side-by-side-canvas.png'),
  });
});
