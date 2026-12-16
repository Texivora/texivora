import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

test('an owner designs with development data, apart from live data', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `data-environments-${crypto.randomUUID()}@example.test`,
    'Data environments owner',
  );
  const workspace = await createWorkspace(page, 'Environments workspace');
  await createApplication(page, workspace, 'Environments app');

  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection' }).click();
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);

  // Live data, the default, starts empty.
  const posts = page.getByRole('region', { name: 'Posts' });
  const data = posts.getByRole('radiogroup', { name: 'Data' });
  const rows = posts
    .getByRole('table', { name: 'Posts items' })
    .getByRole('row');
  await expect(data.getByRole('radio', { name: 'Live' })).toBeChecked();
  await expect(posts.getByText(/^No items yet/)).toBeVisible();

  // Development data starts with samples, which are never published.
  await data.getByRole('radio', { name: 'Development' }).click();
  await expect(page).toHaveURL(/env=development/);
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2)).toContainText('Title 2');
  await expect(posts.getByRole('columnheader', { name: 'Status' })).toHaveCount(
    0,
  );

  await posts.getByRole('link', { name: 'New item' }).click();
  let sheet = page.getByRole('complementary', { name: 'New Posts item' });
  await expect(
    sheet.getByRole('button', { name: 'Save and publish' }),
  ).toHaveCount(0);
  await sheet.getByLabel('Title (required)').fill('Design draft');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('alertdialog', { name: 'Edit live data?' }),
  ).toHaveCount(0);
  sheet = page.getByRole('complementary', { name: 'Design draft' });
  await expect(sheet.getByText('/design-draft', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close item' }).click();
  await expect(rows).toHaveCount(5);

  // Live data has none of it.
  await data.getByRole('radio', { name: 'Live' }).click();
  await expect(posts.getByText(/^No items yet/)).toBeVisible();
  await posts.getByRole('link', { name: 'New item' }).click();
  sheet = page.getByRole('complementary', { name: 'New Posts item' });
  await sheet.getByLabel('Title (required)').fill('Real post');
  await sheet.getByRole('button', { name: 'Save and publish' }).click();
  await page
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  sheet = page.getByRole('complementary', { name: 'Real post' });
  await expect(sheet.getByText('Published', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close item' }).click();

  // Copying live data replaces development data, after a second choice.
  await data.getByRole('radio', { name: 'Development' }).click();
  await expect(rows).toHaveCount(5);
  await posts.getByRole('button', { name: 'Fill' }).click();
  await page.getByRole('menuitem', { name: 'Copy live data' }).click();
  await page
    .getByRole('menuitem', { name: 'Replace development data' })
    .click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Real post');

  // Emptied, development data offers samples again, and a reload keeps it.
  await rows.nth(1).getByRole('checkbox', { name: 'Select item' }).click();
  await posts.getByRole('button', { name: 'Delete', exact: true }).click();
  await posts.getByRole('button', { name: 'Delete 1 item' }).click();
  await expect(posts.getByText(/^No development data/)).toBeVisible();
  await posts.getByRole('button', { name: 'Add sample items' }).click();
  await expect(rows).toHaveCount(4);
  await page.reload();
  await expect(rows).toHaveCount(4);

  await data.getByRole('radio', { name: 'Live' }).click();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Real post');
});
