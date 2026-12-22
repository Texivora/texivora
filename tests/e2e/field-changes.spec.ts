import { expect, type Page, test } from '@playwright/test';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

async function addItem(
  page: Page,
  title: string,
  summary: string,
  confirmLive = false,
) {
  const posts = page.getByRole('region', { name: 'Posts' });
  await posts.getByRole('link', { name: 'New item' }).click();
  const sheet = page.getByRole('complementary', { name: 'New Posts item' });
  await sheet.getByLabel('Title (required)').fill(title);
  await sheet.getByLabel('Summary').fill(summary);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  if (confirmLive) {
    await page
      .getByRole('alertdialog', { name: 'Edit live data?' })
      .getByRole('button', { name: 'Continue editing live data' })
      .click();
  }

  await page
    .getByRole('complementary', { name: title })
    .getByRole('button', { name: 'Close item' })
    .click();
}

test('a designer changes, removes, restores and erases a field', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `field-changes-${crypto.randomUUID()}@example.test`,
    'Field changes owner',
  );
  const workspace = await createWorkspace(page, 'Fields workspace');
  await createApplication(page, workspace, 'Fields app');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection' }).click();
  await page
    .getByRole('dialog', { name: 'New collection' })
    .getByRole('button', { name: 'Create collection' })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await chooseDataEnvironment(page, 'Live');

  // A number that cannot be part of the date each row also shows.
  await addItem(page, 'First', '777', true);
  await addItem(page, 'Second', 'about 5');
  const posts = page.getByRole('region', { name: 'Posts' });
  const table = posts.getByRole('table', { name: 'Posts items' });
  const rows = table.getByRole('row');
  await expect(rows).toHaveCount(3);
  const dialog = page.getByRole('dialog', { name: 'Edit Posts' });

  // A type change that empties a live value says so before it saves.
  await posts.getByRole('link', { name: 'Fields' }).click();
  await dialog.getByRole('combobox', { name: 'Field 2 type' }).click();
  await page.getByRole('option', { name: 'Number' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText(
    '1 of 2 Summary values can’t be converted and will be emptied, such as “about 5”.',
  );
  await dialog.getByRole('button', { name: 'Save anyway' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rows.nth(1)).toContainText('777');
  await expect(rows.nth(2)).not.toContainText('about 5');

  // A removed field keeps its values and can be restored with them.
  await posts.getByRole('link', { name: 'Fields' }).click();
  await dialog.getByRole('button', { name: 'Remove field 2' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    table.getByRole('columnheader', { name: 'Summary' }),
  ).toHaveCount(0);

  await posts.getByRole('link', { name: 'Fields' }).click();
  const removed = dialog.getByRole('region', { name: 'Removed fields' });
  await expect(removed).toContainText('Summary · Number · Values kept');
  await removed.getByRole('button', { name: 'Restore Summary' }).click();
  await expect(removed).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(rows.nth(1)).toContainText('777');

  // Erasing a removed field's values is for good.
  await posts.getByRole('link', { name: 'Fields' }).click();
  await dialog.getByRole('button', { name: 'Remove field 4' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await posts.getByRole('link', { name: 'Fields' }).click();
  await removed
    .getByRole('button', { name: 'Erase the values of Summary' })
    .click();
  await removed.getByRole('button', { name: 'Erase Summary for good' }).click();
  await expect(removed).toContainText('Summary · Number · Values erased');
  await removed.getByRole('button', { name: 'Restore Summary' }).click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    table.getByRole('columnheader', { name: 'Summary' }),
  ).toBeVisible();
  await expect(rows.nth(1)).not.toContainText('777');
});
