import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
  waitForHydration,
} from './helpers';

const stylesheet = `
  :root {
    --background: #fffaf0;
    --foreground: #221100;
    --primary: #b91c1c;
    --primary-foreground: #ffffff;
    --brand-gold: #d4a017;
    --radius: 12px;
    --font-sans: Georgia, serif;
    --shadow-sm: 0 1px 2px black;
  }
  .dark { --background: #1a1208; --foreground: #fdf6e3; --primary: #f87171 }
`;

async function chooseFile(page: Page, name: string, text: string) {
  const importing = page.getByRole('dialog', { name: 'Import theme' });

  if (!(await importing.isVisible())) {
    await page.getByRole('button', { name: 'Import', exact: true }).click();
  }

  await page.getByLabel('Theme file', { exact: true }).setInputFiles({
    name,
    mimeType: name.endsWith('.css') ? 'text/css' : 'application/json',
    buffer: Buffer.from(text),
  });
}

test('a stylesheet becomes a theme draft, and an export brings it back', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `theme-import-${crypto.randomUUID()}@example.test`,
    'Theme import owner',
  );
  const workspace = await createWorkspace(page, 'Theme import workspace');
  await createApplication(page, workspace, 'Theme import test');
  await showProjectTools(page);
  await page.getByRole('link', { name: 'Theme', exact: true }).click();
  await expect(page).toHaveURL(/\/theme$/);
  const primary = page.getByLabel('Color 5 light', { exact: true });
  const save = page.getByRole('button', { name: 'Save theme' });
  const dialog = page.getByRole('dialog', { name: 'Import theme' });
  await expect(primary).toHaveValue('#4f46e5');

  await chooseFile(page, 'broken.json', '{');
  await expect(page.getByText('This file is not valid JSON.')).toBeVisible();

  // Only public websites are read.
  await dialog.getByLabel('Website address').fill('localhost');
  await dialog.getByRole('button', { name: 'Read website' }).click();
  await expect(
    dialog.getByText('Enter the address of a public website'),
  ).toBeVisible();

  // Closing returns to the button that opened it.
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Import', exact: true }),
  ).toBeFocused();

  // Values arrive in the right roles, and a choice can be changed.
  await chooseFile(page, 'theme.css', stylesheet);
  await expect(
    dialog.getByRole('combobox', { name: 'Primary becomes', exact: true }),
  ).toContainText('Primary');
  await expect(dialog.getByText('Not imported: shadow-sm.')).toBeVisible();
  // Only the tokens scroll, so the buttons stay in reach.
  expect(
    await dialog.evaluate((node) => node.scrollHeight - node.clientHeight),
  ).toBe(0);
  await dialog
    .getByRole('combobox', { name: 'Border becomes', exact: true })
    .click();
  await page.getByRole('option', { name: 'Brand gold' }).click();
  await dialog.getByRole('button', { name: 'Apply to draft' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(primary).toHaveValue('#b91c1c');
  await expect(page.getByLabel('Color 5 dark', { exact: true })).toHaveValue(
    '#f87171',
  );
  await expect(page.getByLabel('Color 7 light', { exact: true })).toHaveValue(
    '#d4a017',
  );
  await expect(
    page.getByRole('combobox', { name: 'Text style 4 font', exact: true }),
  ).toContainText('Georgia');

  // Only a save changes the project.
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(primary).toHaveValue('#4f46e5');
  await chooseFile(page, 'theme.css', stylesheet);
  await dialog.getByRole('button', { name: 'Apply to draft' }).click();
  await save.click();
  await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(primary).toHaveValue('#b91c1c');

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const exported = await readFile(await (await downloading).path(), 'utf8');
  await primary.fill('#000000');
  await chooseFile(page, 'texivora-theme.json', exported);
  await dialog.getByRole('button', { name: 'Apply to draft' }).click();
  await expect(primary).toHaveValue('#b91c1c');
  await expect(save).toBeDisabled();
});
