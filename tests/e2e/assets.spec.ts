import { expect, test } from '@playwright/test';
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
  const empty = page.getByText('No images yet', { exact: true });
  await expect(empty).toBeVisible();

  // The empty library sits in the middle of the page, both ways.
  const zone = page.getByRole('presentation').filter({ has: empty });
  const zoneBox = (await zone.boundingBox())!;
  const emptyBox = (await empty.boundingBox())!;
  expect(
    Math.abs(emptyBox.x + emptyBox.width / 2 - (zoneBox.x + zoneBox.width / 2)),
  ).toBeLessThan(2);
  expect(
    Math.abs(
      emptyBox.y + emptyBox.height / 2 - (zoneBox.y + zoneBox.height / 2),
    ),
  ).toBeLessThan(80);

  // Uploads are slow here, so their tiles show while they run.
  let releaseUploads = () => {};

  const uploadsHeld = new Promise<void>((resolve) => {
    releaseUploads = resolve;
  });
  await page.route(/\/api\/projects\/[^/]+\/assets/, async (route) => {
    if (route.request().method() === 'POST') {
      await uploadsHeld;
    }

    await route.continue();
  });

  // Image files dropped from the computer join the library.
  await dropFiles(
    empty,
    [
      { name: 'Logo.png', mimeType: 'image/png', buffer: png },
      { name: 'Spinner.gif', mimeType: 'image/gif', buffer: gif },
    ],
    () => expect(page.getByTestId('asset-drop-target')).toBeVisible(),
  );
  await expect(page.getByTestId('asset-drop-target')).toHaveCount(0);
  const images = page.getByRole('list', { name: 'Images' });
  await expect(
    images.getByRole('listitem', { name: 'Uploading Logo.png', exact: true }),
  ).toBeVisible();
  await expect(
    images.getByRole('listitem', { name: 'Uploading Spinner.gif' }),
  ).toBeVisible();
  releaseUploads();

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

  // Clicking an image previews it, and the address names the image.
  await images.getByRole('link', { name: 'Preview Logo', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Logo', exact: true });
  await expect(preview.getByRole('img', { name: 'Logo' })).toBeVisible();
  await expect(preview).toContainText('2 × 1 · 74 bytes');
  await expect(page).toHaveURL(/[?&]preview=/);
  await expect(
    preview.getByRole('link', { name: 'Download', exact: true }),
  ).toHaveAttribute('download', 'Logo');
  await expect(
    preview.getByRole('button', { name: 'Delete Logo', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await expect(page).not.toHaveURL(/preview=/);
  // Focus returns to the card that opened it, also after browser Back.
  const logoCard = images.getByRole('link', {
    name: 'Preview Logo',
    exact: true,
  });
  await expect(logoCard).toBeFocused();
  await logoCard.press('Enter');
  await expect(preview).toBeVisible();
  await page.goBack();
  await expect(preview).toHaveCount(0);
  await expect(logoCard).toBeFocused();

  // The buttons and the arrow keys step through the images, in grid order.
  const cards = images.getByRole('link', { name: /^Preview / });
  const first = (await cards.nth(0).getAttribute('aria-label'))!.slice(8);
  const second = (await cards.nth(1).getAttribute('aria-label'))!.slice(8);
  await cards.nth(0).click();
  const stepper = page.getByRole('dialog');
  await expect(stepper).toHaveAccessibleName(first);
  await expect(stepper).toContainText('1 of 2');
  await expect(
    stepper.getByRole('button', { name: 'Previous image' }),
  ).toBeDisabled();
  await stepper.getByRole('button', { name: 'Next image' }).click();
  await expect(stepper).toHaveAccessibleName(second);
  await expect(
    stepper.getByRole('button', { name: 'Next image' }),
  ).toBeDisabled();
  await page.keyboard.press('ArrowRight');
  await expect(stepper).toHaveAccessibleName(second);
  await page.keyboard.press('ArrowLeft');
  await expect(stepper).toHaveAccessibleName(first);
  await page.keyboard.press('Escape');
  await expect(stepper).toHaveCount(0);

  // An address naming an image the library lacks says so.
  const library = page.url();
  await page.goto(`${library}?preview=missing`);
  const missing = page.getByRole('dialog', { name: 'Image not found' });
  await expect(missing).toBeVisible();
  await missing
    .getByRole('button', { name: 'Back to the library', exact: true })
    .click();
  await expect(missing).toHaveCount(0);
  await expect(images.getByRole('listitem')).toHaveCount(2);

  // The library opens in a tab of its own, named after it, and opening it
  // again selects that tab rather than adding another.
  await showProjectTools(page);
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await tools.getByRole('link', { name: 'Theme', exact: true }).click();
  const assetsTab = page.getByRole('tab', { name: 'Assets', exact: true });
  await expect(assetsTab).toHaveCount(0);

  for (const _ of [1, 2]) {
    await tools
      .getByRole('link', { name: 'Assets', exact: true })
      .click({ button: 'right' });
    await page
      .getByRole('menuitem', { name: 'Open in new tab', exact: true })
      .click();
    await expect(assetsTab).toHaveCount(1);
    await expect(assetsTab).toHaveAttribute('aria-selected', 'true');
  }

  await expect(
    page.getByRole('tab', { name: 'Theme', exact: true }),
  ).toHaveCount(1);

  // Right-clicking an image offers its actions.
  await images
    .getByRole('link', { name: 'Preview Spinner', exact: true })
    .click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: 'Preview' })).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Download' }),
  ).toHaveAttribute('download', 'Spinner');
  await menu.getByRole('menuitem', { name: 'Delete' }).click();

  // Deleting asks again on the card itself, not in a dialog.
  const confirm = images.getByRole('button', {
    name: 'Confirm deleting Spinner',
  });
  await expect(confirm).toBeFocused();
  await images.getByRole('button', { name: 'Keep the image' }).click();
  await expect(confirm).toHaveCount(0);
  await images.getByRole('button', { name: 'Delete Spinner' }).click();
  await confirm.click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(images.getByRole('listitem')).toHaveCount(1);
  await expect(images.getByText('Logo', { exact: true })).toBeVisible();
});

test('the library keeps its toolbar while it loads or fails, and retries', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `assets-states-${crypto.randomUUID()}@example.test`,
    'Assets states owner',
  );
  const workspace = await createWorkspace(page, 'Assets states workspace');
  await createApplication(page, workspace, 'Assets states app', 'website');

  // Every read is slow and then fails, as when the connection drops. This
  // starts before the tools show, so hovering cannot preload the library.
  await page.route(/_serverFn/, async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();

      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.abort();
  });
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Assets', exact: true })
    .click();
  const title = page.getByRole('heading', {
    name: 'Assets',
    level: 1,
    exact: true,
  });
  await expect(page.getByRole('status')).toContainText('Loading images');
  await expect(title).toBeVisible();
  const alert = page.getByRole('alert').filter({
    hasText: 'Unable to load images.',
  });
  await expect(alert).toBeVisible();
  await expect(title).toBeVisible();

  await page.unrouteAll({ behavior: 'wait' });
  await alert.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByText('No images yet', { exact: true })).toBeVisible();
});
