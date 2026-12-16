import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

test('an owner creates a collection, writes items and publishes one', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `data-${crypto.randomUUID()}@example.test`,
    'Data owner',
  );
  const workspace = await createWorkspace(page, 'Data workspace');
  await createApplication(page, workspace, 'Data app');

  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await expect(
    page.getByText('No collections yet', { exact: true }),
  ).toBeVisible();

  // A new collection starts from the Posts preset.
  await page.getByRole('link', { name: 'New collection' }).click();
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Posts');
  await expect(dialog.getByLabel('Field 1 name')).toHaveValue('Title');
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);
  const posts = page.getByRole('region', { name: 'Posts' });
  await expect(posts.getByText('/posts', { exact: true })).toBeVisible();
  await expect(posts.getByText('No items yet', { exact: true })).toBeVisible();

  // An item without its required title saves as a draft but does not publish.
  await posts.getByRole('link', { name: 'New item' }).click();
  let sheet = page.getByRole('dialog', { name: 'New Posts item' });
  await sheet.getByLabel('Summary').fill('No title yet');
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  sheet = page.getByRole('dialog', { name: 'Untitled' });
  await expect(sheet.getByRole('alert')).toHaveText(
    'Fill in Title before publishing this item.',
  );
  await sheet.getByLabel('Title (required)').fill('Hello world');
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  sheet = page.getByRole('dialog', { name: 'Hello world' });
  await expect(sheet.getByText('Published', { exact: true })).toBeVisible();
  await expect(sheet.getByText('/hello-world', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await posts.getByRole('link', { name: 'New item' }).click();
  sheet = page.getByRole('dialog', { name: 'New Posts item' });
  await sheet.getByLabel('Title (required)').fill('Second post');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Second post' })
      .getByText('Draft', { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  const items = posts.getByRole('list', { name: 'Posts items' });
  await expect(items.getByRole('listitem')).toHaveText([
    /Hello world\s*Published/,
    /Second post\s*Draft/,
  ]);

  // Items move with the order sent to the server.
  await items
    .getByRole('listitem')
    .nth(1)
    .getByRole('button', { name: 'Item actions' })
    .click();
  await page.getByRole('menuitem', { name: 'Move up' }).click();
  await expect(items.getByRole('listitem')).toHaveText([
    /Second post/,
    /Hello world/,
  ]);

  // A field added later shows in every item's form.
  await posts.getByRole('link', { name: 'Fields' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Posts' });
  await edit.getByRole('button', { name: 'Add field' }).click();
  await edit.getByLabel('Field 5 name').fill('Featured');
  await edit.getByRole('combobox', { name: 'Field 5 type' }).click();
  await page.getByRole('option', { name: 'Yes or no' }).click();
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);

  await items.getByRole('link', { name: 'Hello world' }).click();
  sheet = page.getByRole('dialog', { name: 'Hello world' });
  await expect(sheet.getByLabel('Featured')).toBeVisible();

  // The data screen survives a reload with its collection and item open.
  await page.reload();
  await expect(
    page.getByRole('dialog', { name: 'Hello world' }).getByLabel('Featured'),
  ).toBeVisible();
});
