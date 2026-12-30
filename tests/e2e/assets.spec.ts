import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  projectResource,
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

  // Dragging an entry of the sidebar moves it, and does not follow its link.
  const assets = await projectResource(page, 'Assets');
  const theme = await projectResource(page, 'Theme');
  await theme.scrollIntoViewIfNeeded();
  await assets.hover();
  await page.mouse.down();
  await theme.hover();
  await theme.hover();
  await expect(page.getByText('Assets is at place 3 of 3.')).toBeAttached();
  await page.mouse.up();
  await expect(
    page.getByRole('link', { name: /^(Assets|Plugins|Theme)$/ }),
  ).toHaveText(['Plugins', 'Theme', 'Assets']);
  await expect(page).not.toHaveURL(/\/assets$/);

  await assets.click();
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
