import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  projectResource,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

async function addPage(page: Page, name: string) {
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'New page', exact: true }).click();
  await page.getByLabel('New page name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'New page', exact: true }),
  ).toHaveCount(0);
  await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(0);
}

async function savePage(page: Page) {
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
}

async function openPublish(page: Page) {
  await page
    .getByRole('button', {
      name: /^Publish( \(auto publish is on\))?$/,
    })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();

  return dialog;
}

test('an owner publishes saved pages, auto publishes saves and unpublishes', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `publish-${crypto.randomUUID()}@example.test`,
    'Site owner',
  );
  const workspace = await createWorkspace(page, 'Publishing workspace');
  await createApplication(page, workspace, 'Publish test');
  const home = new URL(page.url()).pathname;

  // A second page with its own URL, linked from home.
  await addPage(page, 'About us');
  await page.getByLabel('Page URL').fill('Our Team');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText(/up to 64 lowercase letters/)).toBeVisible();
  await page.getByLabel('Page URL').fill('about/team');
  await placeElement(page, 'Text', 60, 60, 320, 60);
  await page.getByLabel('Text content').fill('Meet the team');
  await savePage(page);

  // The first save of a project that was never published offers publishing,
  // with auto publish on. It is offered only once.
  let dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('switch', { name: 'Auto publish' }),
  ).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(home));
  await expect(page.getByLabel('Page URL')).toHaveCount(0);
  await page.getByLabel('Search title').fill('Only for this page');
  await page.getByRole('button', { name: 'Inherit title' }).click();
  await expect(page.getByLabel('Search title')).toHaveValue('');
  await page.getByLabel('Search title').fill('Publish test home');
  await page
    .getByLabel('Search description')
    .fill('A site published from Studio');
  await placeElement(page, 'Text', 60, 60, 320, 60);
  await page.getByLabel('Text content').fill('Hello visitors');
  await page
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Go to page', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Destination page', exact: true })
    .click();
  await page.getByRole('option', { name: 'About us', exact: true }).click();
  await savePage(page);
  await expect(dialog).toHaveCount(0);

  const slug = `site-${crypto.randomUUID().slice(0, 8)}`;
  const siteUrl = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  // The publishing keybinding opens the dialog.
  await pressKeybinding(page, studioKeys.publish);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Site address')).toHaveValue('publish-test');
  await dialog.getByLabel('Site address').fill('www');
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog.getByText('That address is reserved.')).toBeVisible();
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Live', { exact: true }).first()).toBeVisible();
  await expect(dialog.getByRole('link', { name: siteUrl })).toHaveAttribute(
    'href',
    siteUrl,
  );
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();

  const site = await context.newPage();
  await site.goto(siteUrl);
  await expect(site.getByText('Hello visitors')).toBeVisible();
  await expect(site).toHaveTitle('Publish test home');
  await expect(site.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'A site published from Studio',
  );
  await site.getByRole('link', { name: 'Hello visitors' }).click();
  await expect(site).toHaveURL(`${siteUrl}/about/team/`);
  await expect(site.getByText('Meet the team')).toBeVisible();
  await expect(site).toHaveTitle('About us · Publish test');
  // An address the site does not have shows its Not found page.
  expect((await site.goto(`${siteUrl}/nowhere`))?.status()).toBe(404);
  await expect(site.getByText('Page not found', { exact: true })).toBeVisible();
  await site.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(site.getByText('Hello visitors')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // While auto publish is on, the Publish button shows an icon with a tooltip.
  const indicator = page
    .getByRole('button', { name: 'Publish (auto publish is on)' })
    .getByTestId('auto-publish-indicator');
  await indicator.hover();
  await expect(page.getByRole('tooltip')).toContainText('Auto publish is on');

  // With auto publish on, saving publishes the site.
  await page.getByLabel('Text content').fill('Hello again');
  await savePage(page);
  await expect(
    page.getByText('Saved and published', { exact: true }),
  ).toBeVisible();
  dialog = await openPublish(page);
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await site.reload();
  await expect(site.getByText('Hello again')).toBeVisible();

  // With it off, saved changes wait for Publish changes.
  const auto = dialog.getByRole('switch', { name: 'Auto publish' });
  await auto.click();
  await expect(
    page.getByText('Auto publish is off', { exact: true }),
  ).toBeVisible();
  await expect(auto).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Publish', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Text content').fill('Hello once more');
  await savePage(page);
  dialog = await openPublish(page);
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Publish changes', exact: true })
    .click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await site.reload();
  await expect(site.getByText('Hello once more')).toBeVisible();

  // Every release can be looked at, read-only, on the releases page.
  await dialog.getByRole('button', { name: /^Releases/ }).click();
  await dialog.getByRole('link', { name: 'Open in new tab' }).click();
  await expect(page).toHaveURL(/\/releases/);
  await expect(dialog).toHaveCount(0);
  const releases = page.getByRole('list', { name: 'Releases' });
  await expect(releases.getByRole('link')).toHaveCount(3);
  await expect(releases.getByRole('link').first()).toContainText('#3');
  await expect(releases.getByRole('link').first()).toContainText('Site owner');
  await expect(releases.getByRole('link').first()).toContainText('2 pages');
  await releases.getByRole('link', { name: /Release #1/ }).click();

  // Any release downloads as a zip to host elsewhere.
  const download = page.waitForEvent('download');
  await page
    .getByRole('link', { name: 'Download release #1', exact: true })
    .click();
  const zip = await download;
  expect(zip.suggestedFilename()).toBe(`${slug}-release-1.zip`);
  const bytes = await readFile((await zip.path())!);
  expect(bytes.subarray(0, 2).toString()).toBe('PK');

  // Each release keeps its own address.
  const firstUrl = `http://${slug}-v1.localhost:${new URL(sitesOrigin).port}`;
  await expect(
    page.getByRole('link', { name: 'Open release #1', exact: true }),
  ).toHaveAttribute('href', firstUrl);
  const first = await context.newPage();
  await first.goto(firstUrl);
  await expect(first.getByText('Hello visitors')).toBeVisible();
  await first.close();

  // Making an older release live rolls the site back and turns auto publish
  // off, so the next save does not replace it.
  await page
    .getByRole('button', { name: 'Make release #1 live', exact: true })
    .click();
  await expect(
    page.getByText('Release #1 is live', { exact: true }),
  ).toBeVisible();
  dialog = await openPublish(page);
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await site.reload();
  await expect(site.getByText('Hello visitors')).toBeVisible();
  // The live release has no version in its address.
  await expect(
    page.getByRole('link', { name: 'Open release #1', exact: true }),
  ).toHaveAttribute('href', siteUrl);
  await expect(
    page.getByRole('heading', { name: 'Release #1', exact: true }),
  ).toBeVisible();
  await releases.getByRole('link', { name: /Release #2/ }).click();
  const preview = page.frameLocator('iframe[title="Release #2 preview"]');
  await expect(preview.getByText('Hello again')).toBeVisible();
  // The previewed release stays highlighted once the pointer leaves it.
  await page.mouse.move(0, 0);
  const background = (name: RegExp) =>
    releases
      .getByRole('link', { name })
      .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await background(/Release #2/)).not.toBe(
    await background(/Release #3/),
  );
  // Links work inside the preview, as on the published site.
  await preview.getByRole('link', { name: 'Hello again' }).click();
  await expect(preview.getByText('Meet the team')).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Release page' }),
  ).toContainText('/team');
  await page.reload();
  await waitForHydration(page);
  await expect(preview.getByText('Meet the team')).toBeVisible();

  // The app's own Not found page starts from the default and is edited like
  // any other, until deleting it brings the default back.
  await page.getByRole('button', { name: 'System pages', exact: true }).click();
  await page.getByRole('button', { name: 'Not found', exact: true }).click();
  await page
    .getByRole('region', { name: 'Layers' })
    .getByRole('button', { name: 'Page not found', exact: true })
    .click();
  await page.getByLabel('Text content').fill('You look lost');
  await savePage(page);
  dialog = await openPublish(page);
  await dialog
    .getByRole('button', { name: 'Publish changes', exact: true })
    .click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  expect((await site.goto(`${siteUrl}/nowhere`))?.status()).toBe(404);
  await expect(site.getByText('You look lost')).toBeVisible();
  await site.goto(siteUrl);

  // The menu next to the project's name links to the releases page.
  await (await projectResource(page, 'Releases')).click();
  await expect(page).toHaveURL(/\/releases$/);
  await page.getByRole('button', { name: 'Unpublish', exact: true }).click();
  await page.getByRole('button', { name: 'Unpublish site' }).click();
  await expect(
    page.getByText('Site unpublished', { exact: true }),
  ).toBeVisible();
  dialog = await openPublish(page);
  await expect(
    dialog.getByText('Not published', { exact: true }),
  ).toBeVisible();
  expect((await site.reload())?.status()).toBe(404);

  // The open state is part of the URL, so a reload keeps the dialog open.
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByRole('dialog', { name: 'Publish' })).toBeVisible();
});

test('an owner manages a site in what Publish opens, one part at a time', async ({
  page,
}) => {
  await createAccount(
    page,
    `parts-${crypto.randomUUID()}@example.test`,
    'Site owner',
  );
  const workspace = await createWorkspace(page, 'Parts workspace');
  await createApplication(page, workspace, 'Bakery');
  const dialog = await openPublish(page);
  await dialog.getByRole('button', { name: /^Redirects/ }).click();
  await dialog.getByLabel('Old address').fill('/menu');
  await dialog.getByLabel('New address').fill('/prices');
  await dialog.getByRole('button', { name: 'Add redirect' }).click();
  await expect(
    dialog.getByRole('button', { name: 'Remove the redirect from /menu' }),
  ).toBeVisible();

  await dialog.getByRole('button', { name: /^SEO/ }).click();
  await expect(dialog.getByLabel('Old address')).toHaveCount(0);
  await expect(dialog.getByLabel('Title', { exact: true })).toBeVisible();
  await page.reload();
  await expect(dialog.getByLabel('Title', { exact: true })).toBeVisible();
  await dialog.getByRole('link', { name: 'Open in new tab' }).click();
  await expect(page.getByRole('tab', { name: 'SEO' })).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('an owner gives a site another address, and the old one leads there', async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await createAccount(
    page,
    `address-${crypto.randomUUID()}@example.test`,
    'Site owner',
  );
  const workspace = await createWorkspace(page, 'Moving workspace');
  await createApplication(page, workspace, 'Bakery');
  const old = `site-${crypto.randomUUID().slice(0, 8)}`;
  const urlOf = (slug: string) =>
    `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  const dialog = await openPublish(page);
  await dialog.getByLabel('Site address').fill(old);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog.getByRole('link', { name: urlOf(old) })).toBeVisible();

  await dialog.getByRole('button', { name: 'Change Texivora address' }).click();
  const change = page.getByRole('dialog', {
    name: 'Change the Texivora address',
  });
  const submit = change.getByRole('button', { name: 'Change address' });
  await expect(submit).toBeDisabled();
  await change.getByLabel('Site address').fill('www');
  await submit.click();
  await expect(change.getByText('That address is reserved.')).toBeVisible();
  await change.getByLabel('Site address').fill(`${old}-new`);
  await submit.click();
  await expect(change).toHaveCount(0);
  await expect(
    dialog.getByRole('link', { name: urlOf(`${old}-new`) }),
  ).toBeVisible();

  const site = await context.newPage();
  await site.goto(urlOf(old));
  await expect(site).toHaveURL(`${urlOf(`${old}-new`)}/`);
});

test('an owner chooses how a site shows in browsers, search and shared links', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `seo-${crypto.randomUUID()}@example.test`,
    'Site owner',
  );
  const workspace = await createWorkspace(page, 'Search workspace');
  await createApplication(page, workspace, 'Bakery');
  const slug = `site-${crypto.randomUUID().slice(0, 8)}`;
  const siteUrl = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  const dialog = await openPublish(page);
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: /^SEO/ }).click();

  await page.getByLabel('Title', { exact: true }).fill('Fresh bread');
  await page
    .getByLabel('Description', { exact: true })
    .fill('Baked every morning');
  await page.getByRole('button', { name: 'Choose share image' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page
    .getByRole('dialog', { name: 'Image library' })
    .getByRole('button', { name: /Upload/ })
    .click();
  await (await chooser).setFiles({
    name: 'bread.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(
    page.getByRole('button', { name: 'Change share image' }),
  ).toBeVisible();
  await page.getByRole('switch', { name: 'Show in search engines' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // Auto publish is on, so saving also published it.
  await expect(page.getByText('Saved and published')).toBeVisible();

  const site = await context.newPage();
  await site.goto(siteUrl);
  await expect(site).toHaveTitle('Fresh bread');
  await expect(site.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Baked every morning',
  );
  await expect(site.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex',
  );
  const image = await site
    .locator('meta[property="og:image"]')
    .getAttribute('content');
  expect(image).toContain(`${siteUrl}/_site/images/`);
  expect((await site.goto(image ?? ''))?.status()).toBe(200);
});
