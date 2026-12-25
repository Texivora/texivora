import { expect, type Page, test } from '@playwright/test';
import {
  addQueryStep,
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  selectQueryStep,
  showProjectTools,
  waitForHydration,
  writeSql,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

/** Opens a new project's data, with a Posts collection. */
async function createPosts(page: Page) {
  await createAccount(
    page,
    `queries-${crypto.randomUUID()}@example.test`,
    'Queries owner',
  );
  const workspace = await createWorkspace(page, 'Queries workspace');
  await createApplication(page, workspace, 'Queries app');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection' }).click();
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await dialog.getByRole('button', { name: 'Create collection' }).click();
  await expect(dialog).toHaveCount(0);
}

test('a query is built as a flow or written as SQL, over development data', async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  await createPosts(page);

  const sidebar = page.getByRole('navigation', {
    name: 'Collections',
    exact: true,
  });
  const queryButton = sidebar
    .locator('[data-slot="sidebar-footer"]')
    .getByRole('button', { name: 'Query', exact: true });
  await expect(
    queryButton.locator('[data-slot="query-panel-open"]'),
  ).toBeVisible();
  await pressKeybinding(page, studioKeys.queryPanel);
  await expect(
    queryButton.locator('[data-slot="query-panel-close"]'),
  ).toBeVisible();
  await expect(page).toHaveURL(/queryDock=open/);
  const workbench = page.getByRole('region', { name: 'Query workbench' });
  await expect(
    workbench.getByRole('button', { name: 'Maximize query dock' }),
  ).toBeVisible();
  await expect(
    workbench.getByRole('button', { name: /^Data environment: / }),
  ).toHaveCount(0);
  await chooseDataEnvironment(page, 'Development');
  await expect(
    page.getByRole('region', { name: 'Posts', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Data', exact: true }),
  ).toHaveCount(0);
  const handle = page.getByRole('separator', { name: 'Resize query dock' });
  const dockBefore = (await workbench.boundingBox())!;
  const beforeResize = page.url();
  await handle.focus();
  await page.keyboard.press('ArrowUp');
  await expect(page).toHaveURL(beforeResize);
  await expect
    .poll(async () => (await workbench.boundingBox())!.height)
    .toBeGreaterThan(dockBefore.height);
  await page.getByRole('button', { name: 'Maximize query dock' }).click();
  await expect(page).toHaveURL(/queryDock=full/);
  const query = page.getByRole('region', { name: 'Query' });
  await expect(
    query.locator('header').getByRole('button', { name: 'Restore query dock' }),
  ).toBeVisible();
  const results = page.getByRole('region', { name: 'Results' });
  const rows = results.getByRole('row');

  // A query starts from a collection, and reads its development samples.
  const chart = page.getByLabel('Query flow');
  await expect(chart.locator('.react-flow__node')).toHaveCount(1);
  await expect(
    chart.getByRole('button', { name: /Add step after/ }),
  ).toHaveCount(0);
  await query.getByRole('combobox', { name: 'Collection' }).click();
  await page.getByRole('option', { name: 'Posts' }).click();
  await expect(
    chart.getByText(/^List of Posts, \d+ columns · 3 rows$/),
  ).toBeVisible();
  await expect(chart.locator('.react-flow__attribution')).toHaveCount(0);
  await expect(rows).toHaveCount(4);
  await expect(results).toContainText('Title 1');
  await expect(rows.last()).toBeInViewport();
  const sourceNode = chart.locator('.react-flow__node[data-id="source"]');
  await selectQueryStep(chart, 'source');
  await expect(
    sourceNode.getByRole('complementary', { name: 'Source', exact: true }),
  ).toBeVisible();
  await sourceNode.getByRole('button', { name: 'Collapse query node' }).click();

  // A condition's value stays with it when the one before is removed.
  const plus = chart.getByRole('button', {
    name: 'Add step after Source',
    exact: true,
  });
  await plus.click();
  const chooser = page.getByRole('menu', {
    name: 'Choose a query step',
    exact: true,
  });
  const filterChoice = chooser.getByRole('menuitem', {
    name: 'Filter',
    exact: true,
  });
  await filterChoice.hover();
  await expect(chooser.locator('[data-query-step-label]')).toHaveText('Filter');
  await page.keyboard.press('Escape');
  await expect(chooser).toHaveCount(0);
  await expect(chart.locator('.react-flow__node-step')).toHaveCount(1);
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(filterChoice).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(chooser).toHaveCount(0);
  const filter = page.getByRole('complementary', { name: 'Filter' });
  await filter.getByRole('button', { name: 'Add condition' }).click();
  await filter.getByRole('button', { name: 'Add condition' }).click();
  await filter.getByLabel('Value of condition 1').fill('first');
  await filter.getByLabel('Value of condition 2').fill('second');
  await filter.getByRole('button', { name: 'Remove condition 1' }).click();
  await expect(filter.getByLabel('Value of condition 1')).toHaveValue('second');
  await filter.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(
    chart.locator('.react-flow__node[data-id="filter"]'),
  ).toHaveCount(0);
  await expect(rows).toHaveCount(4);

  // Steps that fit come next, each in its own place; First row makes the
  // result one post.
  await addQueryStep(page, chart, 'Source', 'Limit');
  await expect(page).toHaveURL(/step=limit/);
  const limit = page.getByRole('complementary', { name: 'Limit' });
  await limit.getByRole('switch', { name: 'First row only' }).click();
  await expect(chart.getByText('One Post', { exact: true })).toBeVisible();
  await expect(results.getByRole('heading')).toHaveText('Rows after Limit');
  await expect(rows).toHaveCount(2);

  // Selecting an earlier step shows the rows at that point.
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await selectQueryStep(chart, 'source');
  await expect(results.getByRole('heading')).toHaveText('Rows after Source');
  await expect(rows).toHaveCount(4);
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await selectQueryStep(chart, 'result');
  await expect(results.getByRole('heading')).toHaveText('Results');
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await selectQueryStep(chart, 'source');
  await expect(rows).toHaveCount(4);

  // The SQL tab writes the same query and shows all of its rows, whatever
  // step was selected. A mistake is marked, and the last rows that ran stay.
  await query.getByRole('tab', { name: 'SQL' }).click();
  await expect(page).toHaveURL(/tab=sql/);
  await expect(page).not.toHaveURL(/step=/);
  await expect(results.getByRole('heading')).toHaveText('Results');
  await expect(rows).toHaveCount(2);
  const sql = page.getByRole('textbox', { name: 'Query SQL' });
  await expect(sql).toContainText('LIMIT 1');
  await writeSql(sql, 'SELECT Title FROM posts WHERE');
  await expect(results.getByRole('alert')).toContainText(
    'The last rows that ran are shown.',
  );
  await expect(rows).toHaveCount(2);
  await writeSql(sql, 'SELECT Title FROM posts');
  await expect(results.getByRole('alert')).toHaveCount(0);
  await expect(rows).toHaveCount(4);

  // Off, edits wait for Apply.
  await query.getByRole('switch', { name: 'Apply live edits' }).click();
  await expect(page).toHaveURL(/apply=manual/);
  await writeSql(sql, 'SELECT Title FROM posts LIMIT 2');
  await page.waitForTimeout(1500);
  await expect(rows).toHaveCount(4);
  await query.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(
    query.getByRole('button', { name: 'Apply', exact: true }),
  ).toBeDisabled();

  // SQL the flow cannot draw stays in code, and the draft survives a reload.
  await query.getByRole('switch', { name: 'Apply live edits' }).click();
  await writeSql(sql, 'SELECT DISTINCT Title FROM posts');
  await expect(rows).toHaveCount(4);
  await page.reload();
  await waitForHydration(page);
  await expect(sql).toContainText('SELECT DISTINCT Title FROM posts');
  await sql.click();
  await pressKeybinding(page, studioKeys.queryPanel);
  await expect(workbench).toHaveCount(0);
  await pressKeybinding(page, studioKeys.queryPanel);
  await expect(sql).toContainText('SELECT DISTINCT Title FROM posts');
  await page.getByRole('button', { name: 'Maximize query dock' }).click();
  await query.getByRole('tab', { name: 'Visual' }).click();
  await expect(query.getByText('Edited in code')).toBeVisible();
  await page.getByRole('button', { name: 'Restore query dock' }).click();
  await expect(
    page.getByRole('region', { name: 'Posts', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close query dock' }).click();
  await expect(workbench).toHaveCount(0);
  await page.goBack();
  await expect(workbench).toBeVisible();

  // Steps can still be added and removed after going back.
  await query.getByRole('tab', { name: 'SQL' }).click();
  await writeSql(sql, 'SELECT Title FROM posts');
  await expect(rows).toHaveCount(4);
  await query.getByRole('tab', { name: 'Visual' }).click();
  await addQueryStep(page, chart, 'Source', 'Filter');
  await expect(filter).toBeVisible();
  await filter.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(
    chart.locator('.react-flow__node[data-id="filter"]'),
  ).toHaveCount(0);
  await expect(chart.locator('[data-query-node-exiting]')).toHaveCount(0);

  // Clearing empties the query, so the flow starts again from a source.
  const clear = query.getByRole('button', { name: 'Clear query', exact: true });
  await clear.click();
  await expect(clear).toBeDisabled();
  await expect(chart.getByLabel('Choose a collection')).toBeVisible();
  await expect(rows).toHaveCount(0);
});
