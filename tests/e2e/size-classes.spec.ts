import { expect, type Locator, type Page, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageWidth,
  placeElement,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

/** An element's rendered width, rounded to whole pixels. */
async function renderedWidth(element: Locator) {
  return Math.round((await element.boundingBox())?.width ?? 0);
}

/** A canvas element's width in logical pixels, whatever the zoom. */
async function canvasWidth(element: Locator) {
  return element.evaluate(
    (node) => node.closest<HTMLElement>('[data-element-id]')?.offsetWidth ?? 0,
  );
}

/** Types into the selected element's width and commits it. */
async function setWidth(page: Page, width: number) {
  const input = page
    .getByRole('complementary', { name: 'Element inspector', exact: true })
    .getByRole('spinbutton', { name: 'Width', exact: true });
  await input.fill(String(width));
  await input.press('Tab');
}

test('the size class switcher previews the page at each class width', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `sizes-${crypto.randomUUID()}@example.test`,
    'Size owner',
  );
  const workspace = await createWorkspace(page, 'Size workspace');
  await createApplication(page, workspace, 'Size test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await placeElement(page, 'Text', 60, 60, 320, 80);
  await expect.poll(() => pageWidth(root)).toBe(1440);

  // A web app is designed for desktops; other classes edit their overrides.
  await expect(
    sizes.getByRole('radio', { name: 'Desktop (designed for)' }),
  ).toHaveAttribute('aria-checked', 'true');
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect(page).toHaveURL(/size=compact/);
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(page.getByText('Editing the Phone layout.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toBeEnabled();
  await sizes.getByRole('radio', { name: 'Tablet' }).click();
  await expect(page).toHaveURL(/size=medium/);
  await expect.poll(() => pageWidth(root)).toBe(834);

  await page.getByRole('link', { name: 'Back to Desktop' }).click();
  await expect(page).not.toHaveURL(/size=/);
  await expect.poll(() => pageWidth(root)).toBe(1440);
  await expect(page.getByText(/^Editing the/)).toBeHidden();

  // A preview fills its pane, as the published page fills its window.
  await page.getByRole('button', { name: 'Preview page', exact: true }).click();
  await expect
    .poll(() =>
      root.evaluate((element) => {
        const pane = element.closest('[data-canvas-viewport]')!;

        return Math.abs(
          element.getBoundingClientRect().width - pane.clientWidth,
        );
      }),
    )
    .toBeLessThan(2);
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect.poll(() => pageWidth(root)).toBe(393);
  await sizes.getByRole('radio', { name: /^Desktop/ }).click();
  await page.getByRole('button', { name: 'Edit page', exact: true }).click();
  await expect.poll(() => pageWidth(root)).toBe(1440);

  // Narrow windows keep one button with a menu, so the header still fits.
  await page.setViewportSize({ width: 834, height: 1194 });
  await expect(sizes).toBeHidden();
  await page.getByRole('button', { name: 'Size class: Desktop' }).click();
  await page.getByRole('menuitemradio', { name: 'Phone' }).click();
  await expect(page).toHaveURL(/size=compact/);
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(
    page.getByRole('button', { name: 'Size class: Phone' }),
  ).toBeVisible();
});

test('an owner adapts a page for phones and publishes it', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `adapt-${crypto.randomUUID()}@example.test`,
    'Adapting owner',
  );
  const workspace = await createWorkspace(page, 'Adapting workspace');
  await createApplication(page, workspace, 'Adapt test');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const layers = page.getByRole('tree', { name: 'Page layers' });
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await freePage(page);
  await placeElement(page, 'Text', 60, 60, 320, 60);
  await inspector.getByLabel('Text content').fill('Welcome');
  await setWidth(page, 340);
  await placeElement(page, 'Text', 60, 160, 320, 60);
  await inspector.getByLabel('Text content').fill('Desktop menu');
  const welcome = canvas.getByText('Welcome', { exact: true });
  const menu = canvas.getByText('Desktop menu', { exact: true });

  // A width that fits phones, so only the owner changes it there.
  // On phones the heading is narrower and the menu is hidden.
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect(page.getByText('Editing the Phone layout.')).toBeVisible();
  await inspector.getByRole('button', { name: 'Hide on Phone' }).click();
  await expect(menu).toBeHidden();
  await expect(
    layers.getByRole('treeitem', { name: 'Desktop menu' }).getByLabel('Hidden'),
  ).toBeVisible();
  await layers.getByRole('button', { name: 'Welcome', exact: true }).click();
  await setWidth(page, 300);
  await expect.poll(() => canvasWidth(welcome)).toBe(300);
  await expect(
    inspector.getByRole('button', { name: 'Size changed on Phone' }),
  ).toBeVisible();

  // Desktop keeps its own values.
  await sizes.getByRole('radio', { name: 'Desktop (designed for)' }).click();
  await expect(menu).toBeVisible();
  await expect.poll(() => canvasWidth(welcome)).toBe(340);
  await expect(
    inspector.getByRole('button', { name: 'Size changed on Phone' }),
  ).toHaveCount(0);

  // Resetting brings back what phones cascade from, here the desktop width.
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await inspector
    .getByRole('button', { name: 'Size changed on Phone' })
    .click();
  // The feedback button can cover the menu's lower edge; keys still reach it.
  await page.getByRole('menuitem', { name: 'Reset to Tablet' }).press('Enter');
  await expect.poll(() => canvasWidth(welcome)).toBe(340);
  await setWidth(page, 300);

  // Deleting in a size class asks first, and can hide instead.
  await canvas.click({ position: { x: 5, y: 5 } });
  await layers.getByRole('button', { name: 'Welcome', exact: true }).click();
  await page.keyboard.press('Delete');
  const confirm = page.getByRole('alertdialog', {
    name: 'Delete from every size?',
  });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(welcome).toBeVisible();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  const slug = `adapt-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  // Phones get the adapted layout at their own width, desktops the design.
  const siteUrl = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  const phone = await browser.newPage({
    viewport: { width: 393, height: 852 },
  });
  await phone.goto(siteUrl);
  const phoneWelcome = phone.getByText('Welcome', { exact: true });
  await expect(phoneWelcome).toBeVisible();
  await expect(phone.getByText('Desktop menu', { exact: true })).toBeHidden();
  await expect
    .poll(() => renderedWidth(phoneWelcome.locator('xpath=..')))
    .toBe(300);
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await desktop.goto(siteUrl);
  await expect(
    desktop.getByText('Desktop menu', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      renderedWidth(
        desktop.getByText('Welcome', { exact: true }).locator('xpath=..'),
      ),
    )
    .toBe(340);
  await phone.close();
  await desktop.close();
});
