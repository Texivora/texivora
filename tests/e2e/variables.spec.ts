import { expect, test } from '@playwright/test';
import {
  addQueryStep,
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  showProjectTools,
} from './helpers';

test('a scoped variable links text, formats its value, and keeps the placeholder', async ({
  page,
}) => {
  test.setTimeout(180000);
  await createAccount(
    page,
    `variables-${crypto.randomUUID()}@example.test`,
    'Variables owner',
  );
  const workspace = await createWorkspace(page, 'Variables workspace');
  await createApplication(page, workspace, 'Linked page');
  await showProjectTools(page);
  await page.getByRole('link', { name: 'New variable', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'New variable',
    exact: true,
  });
  await dialog.getByRole('radio', { name: 'Fixed value', exact: true }).click();
  await dialog.getByLabel('Value', { exact: true }).fill('Ada Lovelace');
  await dialog.getByLabel('Name', { exact: true }).fill('person');
  await dialog
    .getByRole('button', { name: 'Create variable', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole('list', { name: 'Page variables' }),
  ).toContainText('person');
  await placeElement(page, 'Text', 50, 60, 300, 70);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  // Words are typed on the canvas, and a value goes in where the caret is.
  await canvas.locator('[data-element-type="text"]').dblclick();
  await page.keyboard.type('Hello !');
  await page.keyboard.press('ArrowLeft');
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await actions
    .getByRole('button', { name: 'Insert value', exact: true })
    .click();
  await page.getByRole('option', { name: 'person', exact: true }).click();
  await expect(
    canvas.getByText('Hello Ada Lovelace!', { exact: true }),
  ).toBeVisible();
  // The element's own words are what Placeholders shows.
  await page.getByLabel('Text content', { exact: true }).fill('Placeholder');
  await canvas
    .getByRole('button', { name: 'Value person › person', exact: true })
    .click();
  const settings = page.getByRole('dialog', {
    name: 'Linked value',
    exact: true,
  });
  // Text is offered text choices only.
  await expect(
    settings.getByRole('combobox', { name: 'Date format', exact: true }),
  ).toHaveCount(0);
  await settings
    .getByRole('combobox', { name: 'Letter case', exact: true })
    .click();
  await page.getByRole('option', { name: 'UPPERCASE', exact: true }).click();
  await page.keyboard.press('Escape');
  // Linked text keeps taking words, even double-clicked on its value.
  await canvas
    .getByRole('button', { name: 'Value person › person', exact: true })
    .dblclick();
  await page.keyboard.press('End');
  await page.keyboard.type(' Bye');
  await page.keyboard.press('Escape');
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await expect(canvas.getByText('Placeholder', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  // Linked, the text has a Loading state with no setup: a skeleton, or an
  // indicator with an icon of its choice.
  await canvas.locator('[data-element-type="text"]').click();
  await actions.getByRole('button', { name: 'States', exact: true }).click();
  const states = page.getByRole('dialog', { name: 'States', exact: true });
  await states.getByRole('option', { name: /^Loading/ }).click();
  await expect(
    page.getByRole('button', { name: 'Element state', exact: true }),
  ).toContainText('Loading');
  await expect(
    canvas.locator('[data-element-type="text"] [data-skeleton]'),
  ).toBeVisible();
  await states.getByRole('combobox', { name: 'Loader', exact: true }).click();
  await page
    .getByRole('option', { name: 'Loading indicator', exact: true })
    .click();
  await expect(
    canvas.locator('[data-loading-indicator="spinner"]'),
  ).toBeVisible();
  await states.getByRole('radio', { name: 'Hourglass', exact: true }).click();
  await expect(
    canvas.locator('[data-loading-indicator="hourglass"]'),
  ).toBeVisible();
  await states
    .getByRole('button', { name: 'Follow data', exact: true })
    .click();
  await expect(canvas.locator('[data-loading-indicator]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Unlinking keeps the words the values show.
  await actions
    .getByRole('button', { name: 'Unlink values', exact: true })
    .click();
  await expect(canvas.locator('[data-value-chip]')).toHaveCount(0);
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
});

test('a list variable creates editable template content and follows its query beside the page', async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `variable-list-${crypto.randomUUID()}@example.test`,
    'List owner',
  );
  const workspace = await createWorkspace(page, 'List workspace');
  const pageUrl = await createApplication(page, workspace, 'List page');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();
  await page.getByRole('link', { name: 'New collection', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'New collection', exact: true })
    .getByRole('button', { name: 'Create collection', exact: true })
    .click();
  await page.goto(pageUrl);
  await showProjectTools(page);
  await page.getByRole('link', { name: 'New variable', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'New variable',
    exact: true,
  });
  await dialog
    .getByRole('combobox', { name: 'Collection', exact: true })
    .click();
  await page.getByRole('option', { name: 'Posts', exact: true }).click();
  // Names are plain words; values are typed by the name's key.
  await dialog.getByLabel('Name', { exact: true }).fill('All posts');
  await dialog
    .getByRole('button', { name: 'Create variable', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  // Variables are not dragged onto the canvas; a container repeats for one.
  await placeElement(page, 'Rectangle', 40, 40, 400, 320);
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await actions
    .getByRole('combobox', { name: 'Repeat contents for', exact: true })
    .click();
  await page.getByRole('option', { name: 'All posts', exact: true }).click();
  await placeElement(page, 'Text', 60, 60, 200, 40);
  await canvas
    .locator('[data-element-type="text"]:not([data-row-copy] *)')
    .first()
    .dblclick();
  await page.keyboard.press('Delete');
  await actions
    .getByRole('button', { name: 'Insert value', exact: true })
    .click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();
  expect(await canvas.locator('[data-row-copy]').count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page
    .getByRole('link', { name: 'Edit the query of All posts', exact: true })
    .click();
  const editorButton = page.getByRole('button', {
    name: 'Edit the query of All posts',
    exact: true,
  });

  if (await editorButton.count()) {
    await editorButton.click();
  }

  const query = page.getByRole('region', {
    name: 'All posts query',
    exact: true,
  });
  // The query docks under the canvas, which still shows its rows.
  const preview = canvas;
  await page
    .getByRole('button', { name: 'Maximize query dock', exact: true })
    .click();
  const chart = query.getByLabel('Query flow', { exact: true });
  const originalViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 900, height: originalViewport.height });
  // Stacked under the canvas, the query and the inspector are tabs.
  await expect(
    page.getByRole('tab', { name: 'Inspector', exact: true }),
  ).toBeVisible();
  // A tab cannot grow, so it offers no maximize.
  await expect(
    page.getByRole('button', { name: /^(Maximize|Restore) query dock$/ }),
  ).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await chart
          .locator('.react-flow__node[data-id="source"]')
          .boundingBox())!.width <
        (await chart.boundingBox())!.width + 1,
    )
    .toBe(true);
  const plus = chart.getByRole('button', {
    name: 'Add step after Source',
    exact: true,
  });
  const anchor = page.locator(`[id="${await plus.getAttribute('id')}"]`);
  await plus.click();
  const radial = page.getByRole('menu', { name: 'Choose a query step' });
  await expect
    .poll(async () => {
      const box = (await radial.boundingBox())!;

      return box.x + box.width;
    })
    .toBeLessThanOrEqual(884.5);
  await expect
    .poll(async () => {
      const box = (await anchor.boundingBox())!;

      return (await radial.boundingBox())!.x - box.x - box.width;
    })
    .toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(radial).toHaveCount(0);
  await page.setViewportSize(originalViewport);
  await page
    .getByRole('button', { name: 'Restore query dock', exact: true })
    .click();
  await addQueryStep(page, chart, 'Source', 'Limit');
  await page
    .getByRole('complementary', { name: 'Limit', exact: true })
    .getByRole('switch', { name: 'First row only', exact: true })
    .click();
  await expect(preview.getByText('Title 2', { exact: true })).toHaveCount(0);
  await query.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(preview.getByText('Title 2', { exact: true })).toBeVisible();
  await addQueryStep(page, chart, 'Source', 'Sort');
  await page
    .getByRole('complementary', { name: 'Sort', exact: true })
    .getByRole('button', { name: 'Add column', exact: true })
    .click();
  await chart.getByRole('button', { name: 'Collapse query node' }).click();
  await chart.getByRole('button', { name: 'Add step after Sort' }).click();
  const choices = page.getByRole('menu', { name: 'Choose a query step' });
  await expect(
    choices.getByRole('menuitem', { name: 'Limit', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(choices).toHaveCount(0);
  await query.getByRole('button', { name: 'Discard', exact: true }).click();
  await query.getByRole('tab', { name: 'SQL', exact: true }).click();
  const sql = query.getByRole('textbox', { name: 'Query SQL', exact: true });
  await sql.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('SELECT * FROM posts LIMIT 1');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Title 2', { exact: true })).toHaveCount(0);
  // Invalid SQL retains the complete last successful query on the preview.
  await sql.fill('SELECT * FROM posts WHERE');
  await expect(query.getByRole('alert')).toContainText('last rows');
  await expect(preview.getByText('Title 1', { exact: true })).toBeVisible();
  await sql.fill("SELECT * FROM posts WHERE Title = 'Title 2'");
  await expect(preview.getByText('Title 2', { exact: true })).toBeVisible();
  await expect(preview.getByText('Title 1', { exact: true })).toHaveCount(0);
  await sql.fill("SELECT * FROM posts WHERE Title = 'Missing'");
  await expect(query.getByRole('alert')).toHaveCount(0);
  await expect(preview.getByText('Title 2', { exact: true })).toHaveCount(0);
  await expect(preview.locator('[data-row-copy]')).toHaveCount(0);
  // Manual Apply followed by Discard must forget both local and applied edits.
  await query.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(preview.getByText('Title 3', { exact: true })).toBeVisible();
  await query
    .getByRole('switch', { name: 'Apply live edits', exact: true })
    .click();
  await sql.fill('SELECT * FROM posts LIMIT 1');
  await query.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(preview.getByText('Title 2', { exact: true })).toHaveCount(0);
  await query.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(preview.getByText('Title 3', { exact: true })).toBeVisible();
  await expect(
    query.getByRole('button', { name: 'Discard', exact: true }),
  ).toBeDisabled();
  await page.waitForTimeout(800);
  await expect(query.getByText('Unsaved query', { exact: true })).toHaveCount(
    0,
  );
  await query
    .getByRole('switch', { name: 'Apply live edits', exact: true })
    .click();
  await sql.fill('SELECT * FROM posts LIMIT 1');

  let releaseSave = () => {};

  const saveResponse = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route(/_serverFn/, async (route) => {
    if (
      route.request().method() === 'POST' &&
      route.request().postData()?.includes('expectedRevision')
    ) {
      const response = await route.fetch();
      await saveResponse;
      await route.fulfill({ response });
    } else {
      await route.continue();
    }
  });
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    query.getByRole('button', { name: 'Saving…', exact: true }),
  ).toBeVisible();
  await sql.fill('SELECT * FROM posts LIMIT 2');
  releaseSave();
  await expect(
    query.getByRole('button', { name: 'Save', exact: true }),
  ).toBeEnabled();
  await expect(query.getByText('Unsaved query', { exact: true })).toBeVisible();
  await page.unroute(/_serverFn/);
  // Saving the query leaves the page's own edits unsaved.
  await page
    .getByRole('textbox', { name: 'Page name', exact: true })
    .fill('Posts');
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(query.getByText('Unsaved query', { exact: true })).toHaveCount(
    0,
  );
  const pageStatus = page
    .getByRole('status')
    .filter({ hasText: /^(Unsaved changes|Saved|Saving…)$/ });
  await expect(pageStatus).toHaveText('Unsaved changes');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(pageStatus).toHaveText('Saved');
  // A draft from this tab cannot overwrite a source saved in another tab.
  await sql.fill('SELECT * FROM posts LIMIT 1');
  const other = await page.context().newPage();
  await other.goto(page.url());
  const otherQuery = other.getByRole('region', {
    name: 'All posts query',
    exact: true,
  });
  await otherQuery
    .getByRole('textbox', { name: 'Query SQL', exact: true })
    .fill('SELECT * FROM posts LIMIT 3');
  await otherQuery.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    otherQuery.getByText('Unsaved query', { exact: true }),
  ).toHaveCount(0);
  await other.close();
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByText('Variables not saved', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByText('This variable changed since this draft started.', {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .locator('[data-sonner-toast]')
    .filter({ hasText: 'This variable changed since this draft started.' })
    .getByRole('button', { name: 'Close toast', exact: true })
    .click();
  await query.getByRole('button', { name: 'Discard', exact: true }).click();
  await expect(sql).toContainText('LIMIT 3');
});
