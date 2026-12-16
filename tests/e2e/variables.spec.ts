import { expect, test } from '@playwright/test';
import {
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
  test.setTimeout(120000);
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
  await page.getByLabel('Text content', { exact: true }).fill('Placeholder');
  await page
    .getByLabel('Linked text', { exact: true })
    .fill('Hello {person.person}!');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await expect(
    canvas.getByText('Hello Ada Lovelace!', { exact: true }),
  ).toBeVisible();
  await page.getByText('{person.person} display', { exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Letter case', exact: true })
    .click();
  await page.getByRole('option', { name: 'UPPERCASE', exact: true }).click();
  await expect(
    canvas.getByText('Hello ADA LOVELACE!', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await expect(canvas.getByText('Placeholder', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await expect(
    canvas.getByText('Hello ADA LOVELACE!', { exact: true }),
  ).toBeVisible();
});

test('a list variable creates editable template content and follows its query beside the page', async ({
  page,
}) => {
  test.setTimeout(120000);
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
  await dialog
    .getByRole('button', { name: 'Create variable', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await page
    .locator('[data-variable-id]')
    .dragTo(canvas, { targetPosition: { x: 80, y: 80 } });
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 2', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Title 3', { exact: true })).toBeVisible();
  expect(await canvas.locator('[data-row-copy]').count()).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page
    .getByRole('link', { name: 'Edit the query of posts', exact: true })
    .click();
  const editorButton = page.getByRole('button', {
    name: 'Edit the query of posts',
    exact: true,
  });

  if (await editorButton.count()) {
    await editorButton.click();
  }

  const query = page.getByRole('region', { name: 'posts query', exact: true });
  await query.getByRole('tab', { name: 'SQL', exact: true }).click();
  const sql = query.getByRole('textbox', { name: 'Query SQL', exact: true });
  await sql.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('SELECT * FROM posts LIMIT 1');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Title 2', { exact: true })).toHaveCount(0);
  await query.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(query.getByText('Unsaved query', { exact: true })).toHaveCount(
    0,
  );
});
