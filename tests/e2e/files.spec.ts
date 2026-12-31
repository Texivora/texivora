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
  await dropFiles(page.getByText('No files yet', { exact: true }), [
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('First') },
  ]);
  const row = page.getByRole('button', { name: 'notes.txt', exact: true });
  await row.click();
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

  await page.getByRole('button', { name: 'All files' }).click();
  await page.getByRole('button', { name: 'More for notes.txt' }).click();
  await page.getByRole('menuitem', { name: 'Remove' }).click();
  await expect(row).toHaveCount(0);
  expect((await site.goto(address))?.status()).toBe(404);
  await page.getByRole('button', { name: 'Show removed files' }).click();
  await page.getByRole('button', { name: 'Recover notes.txt' }).click();
  await expect(row).toBeVisible();
});
