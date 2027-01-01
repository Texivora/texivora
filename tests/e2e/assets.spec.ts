import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  projectResource,
  startCollection,
  waitForHydration,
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

  await (await projectResource(page, 'Assets')).click();
  const empty = page.getByText('No images yet', { exact: true });
  await expect(empty).toBeVisible();

  // Image files dropped from the computer join the library.
  await dropFiles(empty, [
    { name: 'Logo.png', mimeType: 'image/png', buffer: png },
    { name: 'Spinner.gif', mimeType: 'image/gif', buffer: gif },
  ]);
  const images = page.getByRole('list', { name: 'Images' });
  // Added images need no toast: they are in the library.
  await expect(
    images.getByRole('listitem', { name: /^Uploading/ }),
  ).toHaveCount(0);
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

  // Deleting asks again on the card itself.
  const confirm = images.getByRole('button', {
    name: 'Confirm deleting Spinner',
  });
  await images.getByRole('button', { name: 'Delete Spinner' }).click();
  await confirm.click();
  await expect(images.getByRole('listitem')).toHaveCount(1);
  await expect(images.getByText('Logo', { exact: true })).toBeVisible();
});

test('an owner finds the images of a collection and opens the item with one', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `asset-uses-${crypto.randomUUID()}@example.test`,
    'Assets owner',
  );
  const workspace = await createWorkspace(page, 'Asset uses workspace');
  await createApplication(page, workspace, 'Asset uses app');
  await (await projectResource(page, 'Assets')).click();
  await dropFiles(page.getByText('No images yet', { exact: true }), [
    { name: 'Cover.png', mimeType: 'image/png', buffer: png },
    { name: 'Spare.gif', mimeType: 'image/gif', buffer: gif },
  ]);
  const images = page.getByRole('list', { name: 'Images' }).getByRole('img');
  await expect(images).toHaveCount(2);

  await startCollection(page);
  await page
    .getByRole('dialog', { name: 'New collection' })
    .getByRole('button', { name: 'Create collection' })
    .click();
  await page.getByRole('link', { name: 'New item' }).click();
  const form = page.getByRole('complementary', { name: 'New Posts item' });
  await form.getByLabel('Title (required)').fill('Launch day');
  await form.getByRole('button', { name: 'Cover' }).click();
  // The picker filters by itself, and leaves the address of the item alone.
  const address = page.url();
  const picker = page.getByRole('dialog', { name: 'Image library' });
  await picker.getByRole('combobox', { name: 'Show images' }).click();
  await page.getByRole('option', { name: 'Used on pages' }).click();
  await expect(picker.getByText('No page shows an image.')).toBeVisible();
  await picker.getByRole('combobox', { name: 'Show images' }).click();
  await page.getByRole('option', { name: 'All images' }).click();
  await picker.getByRole('button', { name: 'Cover', exact: true }).click();
  expect(page.url()).toBe(address);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  const item = page.getByRole('complementary', { name: 'Launch day' });
  await expect(item).toBeVisible();

  await (await projectResource(page, 'Assets')).click();
  const filter = page.getByRole('combobox', { name: 'Show images' });
  await filter.click();
  await page.getByRole('option', { name: 'Not used' }).click();
  await expect(images).toHaveCount(1);
  await expect(images).toHaveAccessibleName('Spare');
  await filter.click();
  await page.getByRole('option', { name: 'Posts' }).click();
  await expect(images).toHaveAccessibleName('Cover');
  await page.reload();
  await waitForHydration(page);
  await expect(images).toHaveCount(1);
  await expect(images).toHaveAccessibleName('Cover');
  await page.getByRole('link', { name: 'Posts · Launch day' }).click();
  await expect(item).toBeVisible();
});
