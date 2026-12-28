import { expect, test } from '@playwright/test';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  startCollection,
  waitForHydration,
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

  // A new collection starts from the Posts preset.
  await startCollection(page);
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await expect(dialog.getByLabel('Name', { exact: true })).toHaveValue('Posts');
  await expect(dialog.getByLabel('Field 1 name')).toHaveValue('Title');
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);
  const posts = page.getByRole('region', { name: 'Posts' });
  await expect(posts.getByText('/posts', { exact: true })).toBeVisible();

  await chooseDataEnvironment(page, 'Live');
  await expect(posts.getByText(/^No items yet/)).toBeVisible();

  // An item without its required title saves as a draft but does not publish.
  await posts.getByRole('link', { name: 'New item' }).click();
  let sheet = page.getByRole('complementary', { name: 'New Posts item' });
  await sheet.getByLabel('Summary').fill('No title yet');
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  const liveConfirmation = page.getByRole('alertdialog', {
    name: 'Edit live data?',
  });
  await expect(liveConfirmation).toBeVisible();
  await liveConfirmation
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(sheet).toBeVisible();
  await expect(posts.getByText(/^No items yet/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  await liveConfirmation
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  sheet = page.getByRole('complementary', { name: 'Untitled' });
  await expect(sheet.getByRole('alert')).toHaveText(
    'Fill in Title before publishing this item.',
  );
  await sheet.getByLabel('Title (required)').fill('Hello world');
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  await expect(liveConfirmation).toHaveCount(0);
  sheet = page.getByRole('complementary', { name: 'Hello world' });
  await expect(sheet.getByText('Published', { exact: true })).toBeVisible();
  await expect(sheet.getByText('/hello-world', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close item' }).click();

  await posts.getByRole('link', { name: 'New item' }).click();
  sheet = page.getByRole('complementary', { name: 'New Posts item' });
  await sheet.getByLabel('Title (required)').fill('Second post');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page
      .getByRole('complementary', { name: 'Second post' })
      .getByText('Draft', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('complementary', { name: 'Second post' })
    .getByRole('button', { name: 'Close item' })
    .click();

  const table = posts.getByRole('table', { name: 'Posts items' });
  const rows = table.getByRole('row');
  // The header row, then one row for each item.
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText('Hello world');
  await expect(rows.nth(1)).toContainText('Published');
  await expect(rows.nth(2)).toContainText('Second post');
  await expect(rows.nth(2)).toContainText('Draft');

  // A column heading sorts on the server, and the URL keeps the order.
  await table.getByRole('button', { name: 'Title' }).click();
  await expect(page).toHaveURL(/sort=/);
  await expect(rows.nth(1)).toContainText('Hello world');
  await table.getByRole('button', { name: 'Title' }).click();
  await expect(page).toHaveURL(/order=desc/);
  await expect(rows.nth(1)).toContainText('Second post');

  // A double-click edits text in place; Enter saves it.
  await rows.nth(1).getByText('Second post', { exact: true }).dblclick();
  await table
    .getByRole('textbox', { name: 'Title' })
    .fill('Second post, edited');
  await page.keyboard.press('Enter');
  await expect(
    rows.nth(1).getByText('Second post, edited', { exact: true }),
  ).toBeVisible();

  await rows.nth(2).getByRole('link', { name: 'Open item' }).click();
  sheet = page.getByRole('complementary', { name: 'Hello world' });
  await expect(sheet).toBeVisible();

  // The data screen survives a reload with its collection and item open.
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('complementary', { name: 'Hello world' }),
  ).toBeVisible();
  // The table stays in use beside the open item. A save from the table moves
  // the open form onto it, keeping what was typed there, which saves after.
  await expect(rows).toHaveCount(3);
  sheet = page.getByRole('complementary', { name: 'Hello world' });
  await sheet.getByLabel('Summary').fill('Typed beside the table');
  await rows.nth(2).getByText('Hello world', { exact: true }).dblclick();
  await table.getByRole('textbox', { name: 'Title' }).fill('Hello again');
  await page.keyboard.press('Enter');
  sheet = page.getByRole('complementary', { name: 'Hello again' });
  await expect(sheet.getByLabel('Title (required)')).toHaveValue('Hello again');
  await expect(sheet.getByLabel('Summary')).toHaveValue(
    'Typed beside the table',
  );

  // What was saved can be deleted before the lists have loaded again. They
  // wait here until the deletion was sent.
  let release = () => {};

  const deleting = new Promise<void>((done) => {
    release = done;
  });
  const isWrite = (sent: { url(): string; method(): string }) =>
    sent.url().includes('/_serverFn/') && sent.method() === 'POST';

  await page.route('**/_serverFn/**', async (route) => {
    if (route.request().method() === 'GET') {
      await deleting;
    }

    await route.continue();
  });
  const saved = page.waitForResponse((response) => isWrite(response.request()));
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await saved;
  await expect(sheet.getByLabel('Summary')).toHaveValue(
    'Typed beside the table',
  );
  await expect(
    rows.nth(2).getByText('Hello again', { exact: true }),
  ).toBeVisible();

  await sheet.getByRole('button', { name: 'Item actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  const deletion = page.waitForRequest(isWrite);
  await page
    .getByRole('menuitem', { name: 'Delete item', exact: true })
    .click();
  await deletion;
  release();
  await expect(sheet).toHaveCount(0);
  await expect(rows).toHaveCount(2);
});
