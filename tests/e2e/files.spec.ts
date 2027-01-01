import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dropFiles,
  projectResource,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('an owner edits a file, goes back to what it was, and puts it on the site', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `files-${crypto.randomUUID()}@example.test`,
    'Files owner',
  );
  const workspace = await createWorkspace(page, 'Files workspace');
  await createApplication(page, workspace, 'Files app', 'website');

  const slug = `files-${crypto.randomUUID().slice(0, 8)}`;
  await pressKeybinding(page, studioKeys.publish);
  const publish = page.getByRole('dialog', { name: 'Publish' });
  await publish.getByLabel('Site address').fill(slug);
  await publish.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    publish.getByText('Live', { exact: true }).first(),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await (await projectResource(page, 'Files')).click();
  const toolbar = page.getByRole('toolbar', { name: 'Project bar' });
  const chooser = page.waitForEvent('filechooser');
  await toolbar.getByRole('button', { name: 'Upload' }).click();
  await (await chooser).setFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('First'),
  });
  const file = page.getByRole('link', { name: 'notes.txt', exact: true });
  await file.click();
  const text = page.getByRole('textbox', { name: 'notes.txt' });
  await expect(text).toHaveValue('First');
  await text.fill('Second');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  // The address has which version is open.
  await page.getByRole('button', { name: 'Versions' }).click();
  const versions = page.getByRole('dialog').getByRole('listitem');
  // The second one is there once it is saved.
  await expect(versions).toHaveCount(2);
  await versions.last().getByRole('button').click();
  await expect(text).toHaveValue('First');
  await page.reload();
  await expect(text).toHaveValue('First');
  await page.getByRole('button', { name: 'Go back to this one' }).click();
  await expect(page.getByRole('button', { name: 'Replace' })).toBeVisible();
  await expect(text).toHaveValue('First');

  const site = await context.newPage();
  const address = `http://${slug}.localhost:${new URL(sitesOrigin).port}/files/notes.txt`;
  expect((await site.goto(address))?.status()).toBe(404);
  await page.getByRole('switch', { name: 'On the site' }).click();
  await expect(page.getByText(address)).toBeVisible();
  await site.goto(address);
  await expect(site.getByText('First', { exact: true })).toBeVisible();

  await toolbar.getByRole('link', { name: 'All files' }).click();
  await page.getByRole('button', { name: 'More for notes.txt' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(file).toHaveCount(0);
  expect((await site.goto(address))?.status()).toBe(404);
  await page.getByRole('button', { name: 'Show removed files' }).click();
  await page.getByRole('button', { name: 'Recover notes.txt' }).click();
  await expect(file).toBeVisible();
});

test('someone reads a PDF in Studio', async ({ browser, page }) => {
  test.setTimeout(60000);
  await createAccount(
    page,
    `pdf-${crypto.randomUUID()}@example.test`,
    'PDF owner',
  );
  const workspace = await createWorkspace(page, 'PDF workspace');
  await createApplication(page, workspace, 'PDF app', 'website');
  await (await projectResource(page, 'Files')).click();
  await dropFiles(page.getByText('No files yet', { exact: true }), [
    {
      name: 'chapters.pdf',
      mimeType: 'application/pdf',
      buffer: await readFile(new URL('fixtures/chapters.pdf', import.meta.url)),
    },
  ]);
  const file = page.getByRole('link', { name: 'chapters.pdf', exact: true });
  await page.clock.install();
  await file.hover();
  // Give the viewer enough time to exhaust its retries if preload props fail.
  await page.clock.runFor(2000);
  await expect(page.getByText('File viewers was turned off')).toHaveCount(0);
  await file.press('Enter');

  const pdf = page.getByRole('document', { name: 'chapters.pdf' });
  await expect(pdf.getByText('Chapter one')).toBeVisible();
  await expect(page.getByText('Page 1 of 12')).toBeVisible();

  // A direct link has the viewer controls even before the screen hydrates.
  const initial = await browser.newContext({
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
  });

  try {
    const beforeHydration = await initial.newPage();
    await beforeHydration.goto(page.url());
    const toolbar = beforeHydration.getByRole('toolbar', {
      name: 'Project bar',
    });
    await expect(
      toolbar.getByRole('link', { name: 'All files' }),
    ).toBeVisible();
    await expect(toolbar.getByRole('button', { name: 'Upload' })).toHaveCount(
      0,
    );
  } finally {
    await initial.close();
  }

  // Every page is there with the keyboard alone, at another size too.
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.getByText('75%')).toBeVisible();
  await pdf.focus();
  await page.keyboard.press('End');
  await expect(pdf.getByText('Chapter twelve')).toBeVisible();
  await expect(page.getByText('Page 12 of 12')).toBeVisible();

  // A link inside it leads to a page that was not drawn yet.
  await page.keyboard.press('Home');
  await expect(pdf.getByText('Chapter one')).toBeVisible();
  await pdf.getByRole('link').click();
  await expect(page.getByText('Page 12 of 12')).toBeVisible();
});
