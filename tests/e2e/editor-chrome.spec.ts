import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  pageAction,
  waitForHydration,
} from './helpers';

test('editor uses one header, bottom tools and a recoverable floating inspector', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `chrome-${crypto.randomUUID()}@example.test`,
    'Builder owner',
  );
  const workspace = await createWorkspace(page, 'Builder workspace');
  await createApplication(page, workspace, 'Canvas project');
  const header = page.locator('main header');
  const tools = page.getByRole('toolbar', { name: 'Canvas tools' });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await expect(header).toHaveCount(1);
  await expect(header.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await expect(
    header.getByRole('button', { name: 'Save page', exact: true }),
  ).toBeVisible();
  await expect(header.getByRole('button').last()).toHaveAccessibleName(
    'Project actions',
  );
  await expect(
    page.locator('[data-slot="sidebar"]').filter({ has: inspector }),
  ).toBeVisible();
  await expect(
    header.getByRole('button', { name: 'Container', exact: true }),
  ).toHaveCount(0);
  await expect(inspector.getByRole('combobox')).toHaveCount(0);
  await inspector
    .getByRole('radiogroup', { name: 'Layout direction' })
    .getByRole('radio', { name: 'Horizontal', exact: true })
    .click();
  await inspector
    .getByRole('radiogroup', { name: 'Gap', exact: true })
    .getByRole('radio', { name: '32 px', exact: true })
    .click();
  await expect(
    inspector
      .getByRole('radiogroup', { name: 'Gap', exact: true })
      .getByRole('radio', { name: '32 px', exact: true }),
  ).toBeFocused();
  await page.keyboard.down('ArrowLeft');
  await expect(
    inspector
      .getByRole('radiogroup', { name: 'Gap', exact: true })
      .getByRole('radio', { name: '16 px', exact: true }),
  ).toBeChecked();
  await expect(
    inspector
      .getByRole('radiogroup', { name: 'Gap', exact: true })
      .getByRole('radio', { name: '16 px', exact: true }),
  ).toBeFocused();
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await expect(
    inspector
      .getByRole('radiogroup', { name: 'Gap', exact: true })
      .getByRole('radio', { name: '32 px', exact: true }),
  ).toBeChecked();
  await page.keyboard.up('ArrowRight');
  await inspector
    .getByRole('radiogroup', { name: 'Padding', exact: true })
    .getByRole('radio', { name: '12 px', exact: true })
    .click();
  await expect(canvas.locator('[data-element-id="root"] > div')).toHaveCSS(
    'gap',
    '32px',
  );
  await expect(canvas.locator('[data-element-id="root"] > div')).toHaveCSS(
    'padding',
    '12px',
  );
  await page.screenshot({ path: testInfo.outputPath('inspector-docked.png') });
  await page
    .getByRole('button', { name: 'Collapse inspector', exact: true })
    .click();
  await expect(page).toHaveURL(/inspector=closed/);
  await expect(inspector).toHaveCount(0);
  await expect(
    page.getByRole('complementary', { name: 'Quick inspector' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  await expect(page).toHaveURL(/inspector=floating/);
  const floating = page.getByRole('dialog', {
    name: 'Element properties',
    exact: true,
  });
  await expect(floating).toBeVisible();
  await floating
    .getByRole('radiogroup', { name: 'Gap', exact: true })
    .getByRole('radio', { name: '8 px', exact: true })
    .click();
  await floating
    .getByRole('radiogroup', { name: 'Padding', exact: true })
    .getByRole('radio', { name: '24 px', exact: true })
    .click();
  await floating
    .getByRole('radiogroup', { name: 'Layout direction' })
    .getByRole('radio', { name: 'Vertical', exact: true })
    .click();
  await expect(canvas.locator('[data-element-id="root"] > div')).toHaveCSS(
    'gap',
    '8px',
  );
  const expandedHeader = await header.boundingBox();
  const nameBox = await header
    .getByLabel('Page name', { exact: true })
    .boundingBox();
  expect(nameBox!.y).toBeGreaterThanOrEqual(expandedHeader!.y);
  expect(nameBox!.y + nameBox!.height).toBeLessThanOrEqual(
    expandedHeader!.y + expandedHeader!.height,
  );
  await page.screenshot({
    path: testInfo.outputPath('inspector-floating.png'),
  });
  await floating
    .getByRole('button', { name: 'Expand inspector', exact: true })
    .click();
  await expect(inspector).toBeVisible();
  await page
    .getByRole('button', { name: 'Collapse inspector', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  await page.keyboard.press('Escape');
  await expect(floating).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Expand inspector', exact: true })
    .click();
  await expect(inspector).toBeVisible();
  await header.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(
    inspector
      .getByRole('radiogroup', { name: 'Gap', exact: true })
      .getByRole('radio', { name: '8 px', exact: true }),
  ).toBeChecked();
  await tools.getByRole('button', { name: 'Text', exact: true }).click();
  await page
    .getByLabel('Text content')
    .fill('Draft from the floating inspector');
  const nameInput = await page
    .getByLabel('Page name', { exact: true })
    .elementHandle();
  await header
    .getByRole('button', { name: 'Project actions', exact: true })
    .click();
  const manage = page.getByRole('menuitem', {
    name: 'Manage project',
    exact: true,
  });
  await expect(manage.locator('svg')).toHaveCount(1);
  await manage.click();
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect
    .poll(() =>
      nameInput?.evaluate(
        (element) => element === document.getElementById('page-name'),
      ),
    )
    .toBe(true);
  await expect(page.getByLabel('Text content')).toHaveValue(
    'Draft from the floating inspector',
  );
  await pageAction(page, 'Share project');
  await expect(
    page.getByRole('dialog', { name: 'Share project', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Text content')).toHaveValue(
    'Draft from the floating inspector',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole('button', { name: 'Collapse inspector', exact: true })
    .click();
  await expect(tools).toBeInViewport();
  const toolbarBox = await tools.boundingBox();
  const headerBox = await header.boundingBox();
  expect(toolbarBox!.y).toBeGreaterThan(headerBox!.y + headerBox!.height + 50);
  expect(toolbarBox!.x + toolbarBox!.width).toBeLessThanOrEqual(390);
  await page
    .getByRole('button', { name: 'Quick properties', exact: true })
    .click();
  await expect(floating).toBeInViewport();
  await floating
    .getByLabel('Text content')
    .fill('Updated through quick properties');
  await page.keyboard.press('Escape');
  await header.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeAttached();
  await page.screenshot({
    path: testInfo.outputPath('editor-mobile-widget.png'),
  });
});
