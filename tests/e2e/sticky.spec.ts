import { expect, type Locator, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  selectedNodeId,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

/** How far an element is below the top of the page canvas or the window. */
async function top(element: Locator) {
  return Math.round((await element.boundingBox())!.y);
}

/** How far an element starts below the end of another. */
async function below(element: Locator, other: Locator) {
  const [box, above] = [await element.boundingBox(), await other.boundingBox()];

  return Math.round(box!.y - above!.y - above!.height);
}

test('a header stays in view in Preview and on the site, except on phones', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `sticky-${crypto.randomUUID()}@example.test`,
    'Sticky owner',
  );
  const workspace = await createWorkspace(page, 'Sticky workspace');
  await createApplication(page, workspace, 'Sticky test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  const stay = inspector.getByRole('switch', { name: 'Stay in view' });

  // Alone in its container it could not move, and the inspector says so.
  await placeElement(page, 'Rectangle', 60, 60, 300, 80);
  await inspector.getByLabel('Shape text').fill('Header');
  const headerId = await selectedNodeId(page);
  await placeElement(page, 'Rectangle', 60, 200, 300, 150);
  await placeElement(page, 'Rectangle', 60, 400, 300, 200);
  await inspector.getByLabel('Shape text').fill('Long content');
  const height = inspector.getByRole('spinbutton', {
    name: 'Height',
    exact: true,
  });
  const contentId = await selectedNodeId(page);
  await inspector.getByLabel('Layer name', { exact: true }).fill('Details');
  await inspector.getByLabel('Layer name', { exact: true }).blur();
  await height.fill('3000');
  await height.press('Tab');
  await stay.click();
  await expect(inspector.getByText(/It can’t move yet/)).toBeVisible();
  await stay.click();

  await canvas
    .locator(`[data-element-id="${headerId}"]`)
    .click({ position: { x: 20, y: 20 } });
  await stay.click();
  await expect(inspector.getByText(/It can’t move yet/)).toHaveCount(0);
  const distance = inspector.getByLabel('Distance from top', { exact: true });
  await distance.fill('20');
  await distance.press('Tab');
  await expect(canvas.getByLabel('Stays in view')).toBeVisible();

  // It links to the section below it.
  await inspector
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Open link', exact: true }).click();
  await inspector.getByLabel('Link URL', { exact: true }).fill('#details');
  await inspector.getByLabel('Link URL', { exact: true }).blur();

  // Phones let it scroll away.
  await page.getByRole('radio', { name: 'Phone' }).click();
  await stay.click();
  await expect(stay).not.toBeChecked();
  await page.getByRole('radio', { name: 'Desktop' }).click();
  await expect(stay).toBeChecked();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  await page.getByRole('button', { name: 'Preview page', exact: true }).click();
  const header = canvas.getByText('Header', { exact: true });
  await expect(canvas.getByLabel('Stays in view')).toHaveCount(0);
  await canvas.hover();
  await page.mouse.wheel(0, 1000);
  await expect(async () => {
    const content = canvas.getByText('Long content', { exact: true });
    expect(await top(content)).toBeLessThan(await top(header));
  }).toPass();
  await expect(header).toBeInViewport();
  const headerBox = canvas.locator(`[data-element-id="${headerId}"]`);
  const contentBox = canvas.locator(`[data-element-id="${contentId}"]`);
  await headerBox.getByRole('link').click();
  await expect
    .poll(() => below(contentBox, headerBox))
    .toBeGreaterThanOrEqual(0);
  await page.keyboard.press('Escape');

  const slug = `sticky-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    page.getByText('The live site matches your saved pages.'),
  ).toBeVisible();

  for (const { width, stays } of [
    { width: 1440, stays: true },
    { width: 393, stays: false },
  ]) {
    const site = await browser.newPage({ viewport: { width, height: 800 } });
    await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
    const shown = site.getByText('Header', { exact: true });
    await expect(shown).toBeVisible();
    await site.evaluate(() => window.scrollTo(0, 1000));

    if (stays) {
      const box = shown.locator('xpath=../..');
      await expect.poll(() => top(box)).toBe(20);
      await box.getByRole('link').click();
      await expect
        .poll(() => below(site.locator('#details'), box))
        .toBeGreaterThanOrEqual(0);
    } else {
      await expect(shown).not.toBeInViewport();
    }

    await site.close();
  }
});
