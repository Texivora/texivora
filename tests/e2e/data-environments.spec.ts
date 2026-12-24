import { expect, test } from '@playwright/test';
import { browserQuotaPause } from '../../scripts/browser-account.mjs';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('an owner designs with development data, apart from live data', async ({
  page,
}) => {
  test.setTimeout(240000);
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

  // Development data is the default, and live data starts empty.
  const posts = page.getByRole('region', { name: 'Posts' });
  const rows = posts
    .getByRole('table', { name: 'Posts items' })
    .getByRole('row');
  await expect(
    page.getByRole('button', {
      name: 'Data environment: Development',
      exact: true,
    }),
  ).toBeVisible();
  await chooseDataEnvironment(page, 'Live');
  await expect(page).toHaveURL(/env=live/);
  await expect(posts.getByText(/^No items yet/)).toBeVisible();

  // Development data starts with samples, which are never published.
  await chooseDataEnvironment(page, 'Development');
  // Each environment says when it was last published and edited.
  await page
    .getByRole('button', { name: 'Data environment: Development' })
    .click();
  const development = page.getByRole('menuitemradio', {
    name: /^Development/,
  });
  await expect(development).toContainText('Never published');
  await expect(development).toContainText(/Edited (just now|\d+ minutes? ago)/);
  await expect(
    page.getByRole('menuitemradio', { name: /^Live/ }),
  ).toContainText('Nothing published yet');
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/env=/);
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(2)).toContainText('Title 2');
  await expect(posts.getByRole('columnheader', { name: 'Status' })).toHaveCount(
    0,
  );
  await posts.getByRole('button', { name: 'Fill', exact: true }).click();
  await page
    .getByRole('menuitem', { name: 'Add sample items', exact: true })
    .click();
  const fillDialog = page.getByRole('dialog', {
    name: 'Add sample items',
    exact: true,
  });
  await fillDialog.getByRole('combobox', { name: 'Generate with' }).click();
  await page
    .getByRole('option', { name: 'Basic samples', exact: true })
    .click();
  await fillDialog.getByLabel('Number of items').fill('35');
  await page.route(/_serverFn/, async (route) => {
    if (route.request().method() === 'POST') {
      await route.abort();
    } else {
      await route.continue();
    }
  });
  await fillDialog
    .getByRole('button', { name: 'Add items', exact: true })
    .click();
  await expect(fillDialog.getByRole('alert')).toContainText(
    'Sample items not added',
  );
  await expect(fillDialog.getByLabel('Number of items')).toHaveValue('35');
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Sample items not added' }),
  ).toHaveCount(0);
  // The dialog makes the background inert; its rows are still unchanged.
  await expect(page.locator('table[aria-label="Posts items"] tr')).toHaveCount(
    4,
  );
  await page.unroute(/_serverFn/);
  await fillDialog.getByLabel('Number of items').fill('2');
  await expect(fillDialog.getByRole('alert')).toHaveCount(0);
  await fillDialog
    .getByRole('button', { name: 'Add items', exact: true })
    .click();
  await expect(rows).toHaveCount(6);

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
  await expect(rows).toHaveCount(7);

  // Live data has none of it.
  await chooseDataEnvironment(page, 'Live');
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
  // Publishing an item is when live data last went out.
  await page.getByRole('button', { name: 'Data environment: Live' }).click();
  await expect(
    page.getByRole('menuitemradio', { name: /^Live/ }),
  ).toContainText(/Published (just now|\d+ minutes? ago)/);
  await page.keyboard.press('Escape');

  // Copying live data replaces development data, after a second choice.
  await chooseDataEnvironment(page, 'Development');
  await expect(rows).toHaveCount(7);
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
  const samples = page.getByRole('dialog', {
    name: 'Add sample items',
    exact: true,
  });
  await samples.getByRole('combobox', { name: 'Generate with' }).click();
  await page
    .getByRole('option', { name: 'Basic samples', exact: true })
    .click();
  await samples.getByLabel('Number of items').fill('7');
  await samples.getByRole('button', { name: 'Add items', exact: true }).click();
  await expect(rows).toHaveCount(8);
  await page.reload();
  await waitForHydration(page);
  await expect(rows).toHaveCount(8);

  await chooseDataEnvironment(page, 'Live');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Real post');
  await page.getByRole('button', { name: 'Query', exact: true }).click();
  const query = page.getByRole('region', { name: 'Query', exact: true });
  await query
    .getByRole('combobox', { name: 'Collection', exact: true })
    .click();
  await page.getByRole('option', { name: 'Posts', exact: true }).click();
  const results = query.getByRole('region', { name: 'Results', exact: true });
  await expect(results).toContainText('Real post');
  await expect(
    query.getByRole('button', { name: /^Data environment: / }),
  ).toHaveCount(0);
  await chooseDataEnvironment(page, 'Development');
  await expect(results.getByRole('row')).toHaveCount(8);
  await expect(results).not.toContainText('Real post');
  await chooseDataEnvironment(page, 'Live');
  await expect(results.getByRole('row')).toHaveCount(2);
  await expect(results).toContainText('Real post');

  const explorer = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await explorer
    .getByRole('link', { name: 'Add collection', exact: true })
    .click();
  const collection = page.getByRole('dialog', { name: 'New collection' });
  await collection.getByRole('combobox', { name: 'Start from' }).click();
  await page.getByRole('option', { name: 'Team members', exact: true }).click();
  await collection.getByRole('button', { name: 'Create collection' }).click();

  for (const environment of ['Development', 'Live'] as const) {
    await chooseDataEnvironment(page, environment);

    for (const name of ['Posts', 'Team members']) {
      await explorer.getByRole('link', { name, exact: true }).click();
      await expect(
        page.getByRole('button', {
          name: `Data environment: ${environment}`,
          exact: true,
        }),
      ).toBeVisible();
      expect(new URL(page.url()).searchParams.get('env') ?? 'development').toBe(
        environment.toLowerCase(),
      );
    }

    await explorer.getByRole('link', { name: 'Data', exact: true }).click();
    expect(new URL(page.url()).searchParams.get('env') ?? 'development').toBe(
      environment.toLowerCase(),
    );
    await explorer
      .getByRole('link', { name: 'Add collection', exact: true })
      .click();
    expect(new URL(page.url()).searchParams.get('env') ?? 'development').toBe(
      environment.toLowerCase(),
    );
    await expect(collection).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(collection).toBeHidden();
  }
});

test('AI sample submission closes immediately and its notification survives navigation and reload', async ({
  page,
}) => {
  test.setTimeout(240000);
  const streamErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('Stream')) {
      streamErrors.push(message.text());
    }
  });
  await createAccount(
    page,
    `notifications-${crypto.randomUUID()}@example.test`,
    'Notifications owner',
  );
  const workspace = await createWorkspace(page, 'Notifications workspace');
  await createApplication(page, workspace, 'Notifications project');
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
  await chooseDataEnvironment(page, 'Development');
  await page
    .getByRole('region', { name: 'Posts' })
    .getByRole('button', { name: 'Fill', exact: true })
    .click();
  await page
    .getByRole('menuitem', { name: 'Add sample items', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Add sample items',
    exact: true,
  });
  const progress = page.waitForResponse((response) =>
    (response.headers()['content-type'] ?? '').includes('ndjson'),
  );
  await dialog.getByRole('button', { name: 'Add items', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Adding sample data' }),
  ).toBeVisible();
  await progress;
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await page
    .getByRole('button', { name: /^Notifications(?:, \d+ running)?$/ })
    .click();
  const notifications = page.getByRole('dialog', {
    name: 'Notifications',
    exact: true,
  });
  await expect(notifications).toContainText('Notifications project');
  await expect(notifications).toContainText('0 added');
  // Leaving the collection ends its progress stream without an error.
  expect(streamErrors).toEqual([]);
  await expect(notifications).not.toContainText(/OpenRouter|provider/i);
  await browserQuotaPause();
  await expect(
    notifications
      .getByRole('img', { name: 'Waiting for capacity', exact: true })
      .first(),
  ).toBeVisible();
  await expect(
    notifications.getByText('Limit reached', { exact: false }),
  ).toBeVisible();
  await expect(
    page
      .locator('[data-sonner-toast]')
      .filter({ hasText: 'Adding sample data' }),
  ).toHaveCount(0);
  await notifications
    .getByRole('button', { name: 'Pause generation', exact: true })
    .click();
  await expect(
    notifications.getByRole('img', { name: 'Paused', exact: true }).first(),
  ).toBeVisible();
  await expect(
    notifications.getByRole('button', {
      name: 'Clear notification',
      exact: true,
    }),
  ).toHaveCount(0);
  await page.reload();
  await waitForHydration(page);
  await page
    .getByRole('button', { name: /^Notifications(?:, \d+ running)?$/ })
    .click();
  await expect(
    notifications.getByRole('img', { name: 'Paused', exact: true }).first(),
  ).toBeVisible();
  await expect(
    notifications.getByRole('button', {
      name: 'Clear notification',
      exact: true,
    }),
  ).toHaveCount(0);
  await notifications
    .getByRole('button', { name: 'Resume generation', exact: true })
    .click();
  await expect(
    notifications.getByRole('button', {
      name: 'Pause generation',
      exact: true,
    }),
  ).toBeVisible();
  await notifications
    .getByRole('button', { name: 'Stop generation', exact: true })
    .click();
  await expect(
    notifications.getByRole('img', { name: 'Stopped', exact: true }).first(),
  ).toBeVisible();
  await expect(
    notifications.getByRole('button', {
      name: 'Resume generation',
      exact: true,
    }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  await createWorkspace(page, 'Another notifications workspace');
  await page
    .getByRole('button', { name: 'Notifications', exact: true })
    .click();
  await expect(notifications).toContainText('Notifications workspace');
  await notifications
    .getByRole('button', { name: 'Filter notifications', exact: true })
    .click();
  const filters = page.getByRole('dialog', {
    name: 'Filter notifications',
    exact: true,
  });
  await filters
    .getByRole('combobox', { name: 'Filter notifications by project' })
    .click();
  await page
    .getByRole('option', { name: 'Notifications project', exact: true })
    .click();
  await expect(page).toHaveURL(/notificationProject=/);
  await filters
    .getByRole('combobox', { name: 'Filter notifications by workspace' })
    .click();
  await page
    .getByRole('option', {
      name: 'Another notifications workspace',
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/notificationWorkspace=/);
  await page.keyboard.press('Escape');
  await expect(notifications).toContainText('No matching notifications.');
  await page.goBack();
  await expect(notifications).toContainText('Notifications project');
  await notifications
    .getByRole('button', { name: 'Clear finished notifications', exact: true })
    .click();
  await expect(notifications).toContainText(/No (?:matching )?notifications/);
  await page.reload();
  await waitForHydration(page);
  await page
    .getByRole('button', { name: 'Notifications', exact: true })
    .click();
  await expect(notifications).not.toContainText('Adding sample data');
});
