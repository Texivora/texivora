import { expect, test } from '@playwright/test';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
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

  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await expect(
    page.getByText('No collections yet', { exact: true }),
  ).toBeVisible();

  // A wrong link says so, even with no collections to show beside it.
  const dataUrl = page.url();
  await page.goto(`${dataUrl}/${crypto.randomUUID()}`);
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Show all collections' }).click();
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

  // An unsaved item stays while a query closes and the fields are looked at,
  // where the address does not name the collection.
  await page.goto(`${dataUrl}/query?item=new`);
  await waitForHydration(page);
  const draft = page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByLabel('Summary');
  await draft.fill('Not saved yet');
  const workbench = page.getByRole('region', { name: 'Query workbench' });
  await workbench.getByRole('button', { name: 'Close query dock' }).click();
  await expect(workbench).toHaveCount(0);
  await page
    .getByRole('navigation', { name: 'Collections' })
    .getByRole('link', { name: 'Posts' })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Edit fields' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit Posts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Edit Posts' })).toHaveCount(0);
  await expect(draft).toHaveValue('Not saved yet');
  await page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByRole('button', { name: 'Close item' })
    .click();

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

  // The search waits for typing to pause, then asks the server.
  await posts.getByRole('searchbox', { name: 'Search Posts' }).fill('hello');
  await expect(page).toHaveURL(/q=hello/);
  await expect(rows).toHaveCount(2);
  await posts.getByRole('searchbox', { name: 'Search Posts' }).fill('nothing');
  await expect(posts.getByText('No items match “nothing”.')).toBeVisible();
  await posts.getByRole('searchbox', { name: 'Search Posts' }).fill('');
  await expect(rows).toHaveCount(3);

  // A heading's menu adds a filter, which runs on the server and stays in
  // the URL until its chip removes it.
  const titleHead = table.getByRole('columnheader', { name: 'Title' });
  await titleHead.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Filter by this column' }).click();
  const filters = page.getByRole('dialog', { name: 'Filters' });
  // A value typed just before the panel closes still applies.
  await filters
    .getByRole('textbox', { name: 'Value of filter 1' })
    .fill('second');
  await page.keyboard.press('Escape');
  await expect(filters).toHaveCount(0);
  await expect(
    posts.getByRole('button', {
      name: 'Remove filter: Title contains “second”',
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(/filters=/);
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Second post');
  await posts.getByRole('button', { name: /^Filter/ }).click();
  await filters
    .getByRole('combobox', { name: 'Comparison of filter 1' })
    .click();
  // "Is" and "is not" compare whole values, ignoring case.
  await page.getByRole('option', { name: 'is not', exact: true }).click();
  await expect(rows).toHaveCount(3);
  await filters.getByRole('button', { name: 'Add filter' }).click();
  await filters
    .getByRole('textbox', { name: 'Value of filter 2' })
    .fill('hello');
  await expect(rows).toHaveCount(2);
  // Removing a filter leaves the next one with its own value.
  await filters.getByRole('button', { name: 'Remove filter 1' }).click();
  await expect(
    filters.getByRole('textbox', { name: 'Value of filter 1' }),
  ).toHaveValue('hello');
  await page.keyboard.press('Escape');
  // Back undoes the removal.
  await page.goBack();
  await expect(
    posts.getByRole('button', { name: 'Remove filter: Title is not “second”' }),
  ).toBeVisible();
  await posts
    .getByRole('button', { name: 'Remove filter: Title is not “second”' })
    .click();
  await posts
    .getByRole('button', { name: 'Remove filter: Title contains “hello”' })
    .click();
  await expect(page).not.toHaveURL(/filters=/);
  await expect(rows).toHaveCount(3);

  // It also sorts, moves and hides the column.
  await titleHead.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Sort ascending' }).click();
  await expect(page).not.toHaveURL(/order=desc/);
  await expect(rows.nth(1)).toContainText('Hello world');
  const headings = table.getByRole('columnheader');
  const titleAt = (await headings.allTextContents()).indexOf('Title');
  await titleHead.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move right' }).click();
  await expect
    .poll(async () => (await headings.allTextContents()).indexOf('Title'))
    .toBe(titleAt + 1);
  await titleHead.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move left' }).click();
  await expect
    .poll(async () => (await headings.allTextContents()).indexOf('Title'))
    .toBe(titleAt);
  await table
    .getByRole('columnheader', { name: 'Address' })
    .click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Hide column' }).click();
  await expect(
    table.getByRole('columnheader', { name: 'Address' }),
  ).toHaveCount(0);
  await titleHead.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Sort descending' }).click();
  await expect(page).toHaveURL(/order=desc/);

  // A double-click edits text in place; Enter saves it.
  await rows.nth(1).getByText('Second post', { exact: true }).dblclick();
  await table
    .getByRole('textbox', { name: 'Title' })
    .fill('Second post, edited');
  await page.keyboard.press('Enter');
  await expect(
    rows.nth(1).getByText('Second post, edited', { exact: true }),
  ).toBeVisible();

  // Dates come from a calendar.
  await rows.nth(1).getByTitle('Double-click to pick a date').dblclick();
  const calendar = page.getByRole('dialog', { name: 'Published on' });
  await calendar.getByRole('button', { name: /15/ }).first().click();
  await expect(calendar).toHaveCount(0);
  await expect(
    rows.nth(1).getByTitle('Double-click to pick a date'),
  ).toHaveText(/15/);

  // Columns can be hidden.
  await posts.getByRole('button', { name: 'Columns' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Summary' }).click();
  await page.keyboard.press('Escape');
  await expect(
    table.getByRole('columnheader', { name: 'Summary' }),
  ).toHaveCount(0);

  // A field added later shows in every item's form.
  await posts.getByRole('link', { name: 'Fields' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Posts' });
  await edit.getByRole('button', { name: 'Add field' }).click();
  await edit.getByLabel('Field 5 name').fill('Featured');
  await edit.getByRole('combobox', { name: 'Field 5 type' }).click();
  await page.getByRole('option', { name: 'Yes or no' }).click();
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(edit).toHaveCount(0);

  await rows.nth(2).getByRole('link', { name: 'Open item' }).click();
  sheet = page.getByRole('complementary', { name: 'Hello world' });
  await expect(sheet.getByLabel('Featured')).toBeVisible();

  // Publishing filled in its date; the form can still pick another, by
  // month and year too.
  await expect(sheet.getByRole('button', { name: 'Published on' })).toHaveText(
    await page.evaluate(() =>
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(),
    ),
  );
  await sheet.getByRole('button', { name: 'Published on' }).click();
  await calendar.getByRole('combobox', { name: /year/i }).click();
  await page.getByRole('option', { name: '2024', exact: true }).click();
  await calendar.getByRole('combobox', { name: /month/i }).click();
  await page.getByRole('option', { name: /^Mar/ }).click();
  await calendar.getByRole('button', { name: /March 4/ }).click();
  await expect(calendar).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Published on' })).toHaveText(
    'Mar 4, 2024',
  );

  // The data screen survives a reload with its collection and item open.
  await page.reload();
  await waitForHydration(page);
  await expect(
    page
      .getByRole('complementary', { name: 'Hello world' })
      .getByLabel('Featured'),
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
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    sheet.getByRole('button', { name: 'Save', exact: true }),
  ).toBeDisabled();
  await expect(sheet.getByLabel('Summary')).toHaveValue(
    'Typed beside the table',
  );
  await expect(
    rows.nth(2).getByText('Hello again', { exact: true }),
  ).toBeVisible();

  // Its other actions are in a menu in its header, which Escape closes alone.
  const itemActions = sheet.getByRole('button', { name: 'Item actions' });
  await itemActions.click();
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Delete item', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await itemActions.click();
  await expect(
    page.getByRole('menuitem', { name: 'Delete', exact: true }),
  ).toBeVisible();
  await page.getByRole('menuitem', { name: 'Unpublish' }).click();
  await expect(sheet.getByText('Draft', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close item' }).click();

  // A collection is renamed from its place in the list.
  const list = page.getByRole('navigation', { name: 'Collections' });
  await list.getByRole('link', { name: 'Posts' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await list.getByRole('textbox', { name: 'Rename Posts' }).fill('Articles');
  await page.keyboard.press('Enter');
  await expect(list.getByRole('link', { name: 'Articles' })).toBeVisible();
  const articles = page.getByRole('region', { name: 'Articles' });
  const articleRows = articles
    .getByRole('table', { name: 'Articles items' })
    .getByRole('row');

  // Selected items are deleted together, after a second click.
  await articleRows
    .nth(1)
    .getByRole('checkbox', { name: 'Select item' })
    .click();
  await articles.getByRole('button', { name: 'Delete', exact: true }).click();
  await articles.getByRole('button', { name: 'Delete 1 item' }).click();
  await expect(articleRows).toHaveCount(2);
  await expect(articleRows.nth(1)).toContainText('Hello again');

  // A collection opens in a tab of its own, named after it, once.
  const articlesTab = page.getByRole('tab', { name: /^Articles/ });

  for (const _ of [1, 2]) {
    await list
      .getByRole('link', { name: 'Articles' })
      .click({ button: 'right' });
    await page
      .getByRole('menuitem', { name: 'Open in new tab', exact: true })
      .click();
    await expect(articlesTab).toHaveCount(1);
    await expect(articlesTab).toHaveAttribute('aria-selected', 'true');
  }

  // A collection has its own address, which Back and Forward follow.
  const articlesUrl = page.url();
  expect(new URL(articlesUrl).pathname).toMatch(/\/data\/[0-9a-f-]{36}$/);
  const missing = new URL(articlesUrl);
  missing.pathname = missing.pathname.replace(
    /[0-9a-f-]{36}$/,
    crypto.randomUUID(),
  );
  await page.goto(missing.href);
  await waitForHydration(page);
  await expect(page.getByText('Collection not found')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(articlesUrl);
  await expect(articleRows).toHaveCount(2);
  await page.goForward();
  await expect(page.getByText('Collection not found')).toBeVisible();

  // An item is deleted from its menu, after a second choice there.
  await page.goBack();
  await articleRows.nth(1).getByRole('link', { name: 'Open item' }).click();
  sheet = page.getByRole('complementary', { name: 'Hello again' });
  await sheet.getByRole('button', { name: 'Item actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await page
    .getByRole('menuitem', { name: 'Delete item', exact: true })
    .click();
  await expect(sheet).toHaveCount(0);
  await expect(articles.getByText(/^No items yet/)).toBeVisible();
});
