import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

// A 2×1 PNG: one red pixel and one transparent one.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAwAAADQEB/pVY9iEAAAAASUVORK5CYII=',
  'base64',
);
// A 1×1 GIF.
const gif = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64',
);

test('an owner uploads images to the project library and deletes one', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `assets-${crypto.randomUUID()}@example.test`,
    'Assets owner',
  );
  const workspace = await createWorkspace(page, 'Assets workspace');
  await createApplication(page, workspace, 'Assets app', 'website');

  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Assets', exact: true })
    .click();
  await expect(page.getByText('No images yet', { exact: true })).toBeVisible();

  await page.getByLabel('Image files').setInputFiles([
    { name: 'Logo.png', mimeType: 'image/png', buffer: png },
    { name: 'Spinner.gif', mimeType: 'image/gif', buffer: gif },
  ]);
  await expect(page.getByText('2 images added', { exact: true })).toBeVisible();

  const images = page.getByRole('list', { name: 'Images' });
  await expect(images.getByRole('listitem')).toHaveCount(2);
  await expect(images.getByText('2 × 1 · 74 bytes')).toBeVisible();
  // The preview loads through the authorized asset route.
  await expect
    .poll(() =>
      images
        .getByRole('img', { name: 'Logo', exact: true })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(2);

  // An SVG is refused before it is sent.
  await page.getByLabel('Image files').setInputFiles({
    name: 'Drawing.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
  });
  await expect(
    page.getByText('Unable to add the image', { exact: true }),
  ).toBeVisible();
  await expect(images.getByRole('listitem')).toHaveCount(2);

  await images.getByRole('button', { name: 'Delete Spinner' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete Spinner?' });
  await dialog.getByRole('button', { name: 'Delete image' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(images.getByRole('listitem')).toHaveCount(1);
  await expect(images.getByText('Logo', { exact: true })).toBeVisible();
});
