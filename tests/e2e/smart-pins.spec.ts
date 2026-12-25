import { expect, type Locator, test } from '@playwright/test';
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

/** How far an element's center is from its page's center, in logical pixels. */
async function offCenter(element: Locator) {
  return element.evaluate((node) => {
    const box = node.closest<HTMLElement>('[data-element-id]') ?? node;
    const root =
      box.closest<HTMLElement>('[data-element-id="root"]') ??
      document.documentElement;
    const scale = root.getBoundingClientRect().width / root.offsetWidth || 1;
    const own = box.getBoundingClientRect();
    const page = root.getBoundingClientRect();

    return Math.abs(
      Math.round(
        (own.left + own.width / 2 - (page.left + page.width / 2)) / scale,
      ),
    );
  });
}

test('an element placed in the center stays centered at every width', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `pins-${crypto.randomUUID()}@example.test`,
    'Pin owner',
  );
  const workspace = await createWorkspace(page, 'Pin workspace');
  await createApplication(page, workspace, 'Pin test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await freePage(page);
  // Drawn by hand a few pixels off the center of the 1440 pixel frame.
  await placeElement(page, 'Text', 603, 200, 240, 64);
  await inspector.getByLabel('Text content').fill('Centered');
  const text = canvas.getByText('Centered', { exact: true });
  await expect.poll(() => offCenter(text)).toBe(0);

  await page
    .getByRole('radiogroup', { name: 'Size class' })
    .getByRole('radio', { name: 'Tablet' })
    .click();
  await expect.poll(() => pageWidth(root)).toBe(834);
  await expect.poll(() => offCenter(text)).toBe(0);

  await page
    .getByRole('radiogroup', { name: 'Size class' })
    .getByRole('radio', { name: 'Desktop (designed for)' })
    .click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  const slug = `pins-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  // A window wider than the frame still has it in the middle.
  const site = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  const published = site.getByText('Centered', { exact: true });
  await expect(published).toBeVisible();
  await expect
    .poll(async () => {
      const box = await published.locator('xpath=..').boundingBox();

      return Math.round((box?.x ?? 0) + (box?.width ?? 0) / 2);
    })
    .toBe(960);
  await site.close();
});
