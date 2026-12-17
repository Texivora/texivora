import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

/** Replaces the SQL tab's query with new text. */
async function writeSql(page: Page, text: string) {
  const editor = page.getByRole('textbox', { name: 'Query SQL' });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(text);
  await page.keyboard.press('Escape');
}

/** Samples rendered frames so transitions cannot silently become instant jumps. */
async function transitionFrames(page: Page, selector: string) {
  return page.evaluate(async (selector) => {
    const frames: { width: number; height: number }[] = [];
    const start = performance.now();
    await new Promise<void>((resolve) => {
      function frame(now: number) {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        frames.push({ width: box?.width ?? 0, height: box?.height ?? 0 });

        if (now - start < 600) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      }

      requestAnimationFrame(frame);
    });

    return frames;
  }, selector);
}

test('a query is built as a flow or written as SQL, over development data', async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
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
  const sidebarBox = (await sidebar.boundingBox())!;
  const footer = sidebar.locator('[data-slot="sidebar-footer"]');
  const pagination = page.locator('[data-slot="items-pagination"]');
  await expect
    .poll(async () =>
      Math.abs(
        (await footer.boundingBox())!.y - (await pagination.boundingBox())!.y,
      ),
    )
    .toBeLessThan(1);
  expect((await queryButton.boundingBox())!.y).toBeGreaterThan(
    sidebarBox.y + sidebarBox.height - 64,
  );
  const opening = transitionFrames(page, '[aria-label="Query workbench"]');
  await page.keyboard.press('ControlOrMeta+j');
  const dockFrames = await opening;
  const dockHeight = dockFrames.at(-1)!.height;
  expect(
    dockFrames.filter(
      (frame) => frame.height > 5 && frame.height < dockHeight - 5,
    ).length,
  ).toBeGreaterThan(1);
  await expect(
    queryButton.locator('[data-slot="query-panel-close"]'),
  ).toBeVisible();
  await expect(page).toHaveURL(/queryDock=open/);
  const workbench = page.getByRole('region', { name: 'Query workbench' });
  await expect(
    workbench.getByRole('button', { name: 'Maximize query dock' }),
  ).toBeVisible();
  await expect(
    workbench.getByRole('switch', { name: 'Development data' }),
  ).toHaveCount(0);
  await page
    .getByRole('region', { name: 'Posts', exact: true })
    .getByRole('switch', { name: 'Development data' })
    .check();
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
  await query.getByRole('combobox', { name: 'Collection' }).click();
  await page.getByRole('option', { name: 'Posts' }).click();
  const chart = page.getByLabel('Query flow');
  await expect(
    chart.getByText(/^List of Posts, \d+ columns · 3 rows$/),
  ).toBeVisible();
  await expect(chart.locator('.react-flow__attribution')).toHaveCount(0);
  const resultNode = chart.locator('.react-flow__node[data-id="result"]');
  await expect
    .poll(async () => {
      const result = (await resultNode.boundingBox())!;
      const suggestions = await chart
        .locator('.react-flow__node-suggestion')
        .all();

      return (
        await Promise.all(
          suggestions.map(async (node) => {
            const box = (await node.boundingBox())!;

            return box.y + box.height;
          }),
        )
      ).every((bottom) => bottom < result.y);
    })
    .toBe(true);
  await expect(rows).toHaveCount(4);
  await expect(results).toContainText('Title 1');
  await expect(rows.last()).toBeInViewport();
  const sourceNode = chart.locator('.react-flow__node[data-id="source"]');
  const collapsedWidth = (await sourceNode.boundingBox())!.width;
  const expanding = transitionFrames(
    page,
    '.react-flow__node[data-id="source"]',
  );
  await sourceNode.click();
  const nodeFrames = await expanding;
  const expandedWidth = nodeFrames.at(-1)!.width;
  expect(
    nodeFrames.some(
      (frame) =>
        frame.width > collapsedWidth + 5 && frame.width < expandedWidth - 5,
    ),
  ).toBe(true);
  await expect(
    sourceNode.getByRole('complementary', { name: 'Source', exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await sourceNode.boundingBox())!.width)
    .toBeGreaterThan(collapsedWidth + 100);
  await sourceNode.getByRole('button', { name: 'Collapse query node' }).click();

  // A condition's value stays with it when the one before is removed.
  await chart.getByRole('button', { name: 'Filter', exact: true }).click();
  const filter = page.getByRole('complementary', { name: 'Filter' });
  const collapseAction = filter.getByRole('button', {
    name: 'Collapse query node',
  });
  const removeAction = filter.getByRole('button', {
    name: 'Remove',
    exact: true,
  });
  await expect
    .poll(async () => {
      const collapse = (await collapseAction.boundingBox())!;
      const remove = (await removeAction.boundingBox())!;

      return Math.abs(remove.x - (collapse.x + collapse.width));
    })
    .toBeLessThan(12);
  await filter.getByRole('button', { name: 'Add condition' }).click();
  await filter.getByRole('button', { name: 'Add condition' }).click();
  await filter.getByLabel('Value of condition 1').fill('first');
  await filter.getByLabel('Value of condition 2').fill('second');
  await filter.getByRole('button', { name: 'Remove condition 1' }).click();
  await expect(filter.getByLabel('Value of condition 1')).toHaveValue('second');
  await filter.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(rows).toHaveCount(4);

  // Steps that fit come next, each in its own place; First row makes the
  // result one post.
  await chart
    .getByRole('button', { name: 'Sort', exact: true })
    .click({ trial: true, timeout: 5000 });
  await chart.getByRole('button', { name: 'Limit' }).click();
  await expect(page).toHaveURL(/step=limit/);
  const limit = page.getByRole('complementary', { name: 'Limit' });
  await limit.getByRole('switch', { name: 'First row only' }).click();
  await expect(chart.getByText('One Post', { exact: true })).toBeVisible();
  await expect(results.getByRole('heading')).toHaveText('Rows after Limit');
  await expect(rows).toHaveCount(2);

  // Selecting an earlier step shows the rows at that point.
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await chart.getByText('Source', { exact: true }).click();
  await expect(results.getByRole('heading')).toHaveText('Rows after Source');
  await expect(rows).toHaveCount(4);
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await chart.locator('.react-flow__node[data-id="result"]').click();
  await expect(results.getByRole('heading')).toHaveText('Results');
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await chart.getByText('Source', { exact: true }).click();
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
  await writeSql(page, 'SELECT Title FROM posts WHERE');
  await expect(results.getByRole('alert')).toContainText(
    'The last rows that ran are shown.',
  );
  await expect(rows).toHaveCount(2);
  await writeSql(page, 'SELECT Title FROM posts');
  await expect(results.getByRole('alert')).toHaveCount(0);
  await expect(rows).toHaveCount(4);

  // Off, edits wait for Apply.
  await query.getByRole('switch', { name: 'Apply live edits' }).click();
  await expect(page).toHaveURL(/apply=manual/);
  await writeSql(page, 'SELECT Title FROM posts LIMIT 2');
  await page.waitForTimeout(1500);
  await expect(rows).toHaveCount(4);
  await query.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(rows).toHaveCount(3);
  await expect(
    query.getByRole('button', { name: 'Apply', exact: true }),
  ).toBeDisabled();

  // SQL the flow cannot draw stays in code, and the draft survives a reload.
  await query.getByRole('switch', { name: 'Apply live edits' }).click();
  await writeSql(page, 'SELECT DISTINCT Title FROM posts');
  await expect(rows).toHaveCount(4);
  await page.reload();
  await expect(sql).toContainText('SELECT DISTINCT Title FROM posts');
  await sql.click();
  await page.keyboard.press('ControlOrMeta+j');
  await expect(workbench).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+j');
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
});
