import { expect, type Locator, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  showProjectTools,
} from './helpers';

// A 2×1 PNG: one red pixel and one transparent one.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  'base64',
);

function naturalWidth(image: Locator) {
  return image.evaluate((element: HTMLImageElement) => element.naturalWidth);
}

test('an owner drops, picks and drags images onto a page and publishes them', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `page-images-${crypto.randomUUID()}@example.test`,
    'Images owner',
  );
  const workspace = await createWorkspace(page, 'Page images workspace');
  await createApplication(page, workspace, 'Image site');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const images = canvas.locator('[data-element-type="image"]');

  // An image file dropped from the computer joins the library and the page.
  await dropFiles(
    root,
    [{ name: 'Logo.png', mimeType: 'image/png', buffer: png }],
    () => expect(canvas).toHaveAttribute('data-image-drop', ''),
  );
  await expect(images).toHaveCount(1);
  await expect(canvas).not.toHaveAttribute('data-image-drop');
  await expect.poll(() => naturalWidth(images.locator('img'))).toBe(2);
  // It is selected, described by its name until the owner writes alt text.
  await expect(images).toHaveAttribute('data-selected', 'true');
  const alt = page.getByLabel('Alt text', { exact: true });
  await expect(alt).toHaveValue('Logo');
  await alt.fill('Our logo');
  await page.getByRole('radio', { name: 'Fit', exact: true }).click();
  await expect(images.locator('img')).toHaveCSS('object-fit', 'contain');
  await expect(images.locator('img')).toHaveAttribute('alt', 'Our logo');

  // The Image tool places a library image too.
  await page.getByRole('button', { name: 'Image', exact: true }).click();
  const library = page.getByRole('dialog', { name: 'Image library' });
  const tile = library.getByRole('button', { name: 'Logo', exact: true });
  await expect(tile).toBeVisible();
  await tile.click();
  await expect(library).toHaveCount(0);
  await expect(images).toHaveCount(2);

  // A library image dragged onto the page lands there.
  await page.getByRole('button', { name: 'Image', exact: true }).click();
  await library.getByRole('button', { name: 'Logo', exact: true }).dragTo(root);
  await expect(images).toHaveCount(3);
  await page.keyboard.press('Escape');

  // Publishing carries the image with the page.
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();
  const slug = `images-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  const published = site.getByRole('img', { name: 'Our logo' });
  await expect(published).toBeVisible();
  await expect(published).toHaveAttribute('src', /^\/_site\/images\/.+\.png$/);
  await expect.poll(() => naturalWidth(published)).toBe(2);
  await site.close();

  // The library keeps an image a saved page shows.
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Assets', exact: true })
    .click();
  // A used image wears a link badge that names its pages on hover.
  const usage = page.getByRole('button', { name: 'Used on 1 page' });
  await usage.hover();
  const usedOn = page.getByRole('list', { name: 'Pages using this image' });
  await expect(usedOn.getByRole('link', { name: 'Home' })).toHaveAttribute(
    'href',
    /\/apps\/[^/]+\/pages\/[^/]+$/,
  );
  await page.mouse.move(0, 0);
  await expect(usedOn).toHaveCount(0);

  // The preview names them too.
  await page.getByRole('link', { name: 'Preview Logo' }).click();
  const preview = page.getByRole('dialog', { name: 'Logo' });
  await expect(
    preview.getByText('Used on 1 page', { exact: true }),
  ).toBeVisible();
  await expect(
    preview
      .getByRole('list', { name: 'Pages using this image' })
      .getByRole('link', { name: 'Home' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Delete Logo' }).click();
  await page.getByRole('button', { name: 'Confirm deleting Logo' }).click();
  // The refusal is the one thing worth a toast; the image stays.
  await expect(
    page.getByText('Unable to delete Logo', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('A page still shows this image: Home.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Delete Logo', exact: true }),
  ).toBeVisible();
});
