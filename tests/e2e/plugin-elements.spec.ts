import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import { connectAgent, toolAnswer } from './agent';
import {
  createAccount,
  createApplication,
  createWorkspace,
  freePage,
  waitForHydration,
} from './helpers';

test('puts what a plugin draws on a page, changes it and publishes it', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `elements-${crypto.randomUUID()}@example.test`,
    'Elements owner',
  );
  const workspace = await createWorkspace(page, 'Elements workspace');
  await createApplication(page, workspace, 'Elements');
  await freePage(page);
  await page.getByRole('button', { name: 'Elements', exact: true }).click();
  await page.getByRole('button', { name: /^Callout/ }).click();

  const canvas = page.getByLabel('Page canvas', { exact: true });
  const callout = canvas.locator('[data-element-type="plugin"]');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await expect(callout).toContainText('Good to know');

  // The plugin says what can be changed about it.
  const title = inspector.getByLabel('Title', { exact: true });
  await title.fill('Open <late>');
  await title.blur();
  await expect(callout).toContainText('Open <late>');

  // Its CSS is only about its own parts, and loads nothing.
  const css = inspector.getByLabel('CSS of root', { exact: true });
  await css.fill('background: url(https://example.com/a.png);');
  await css.blur();
  await expect(inspector.getByText(/This CSS can’t be used/)).toBeVisible();
  await css.fill('background: rgb(1, 2, 3);');
  await css.blur();
  await expect(callout.locator('strong').locator('..')).toHaveCSS(
    'background-color',
    'rgb(1, 2, 3)',
  );

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The first save of a project offers to publish it.
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `site-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    page.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(
    site.getByText('Open <late>', { exact: true }).locator('..'),
  ).toHaveCSS('background-color', 'rgb(1, 2, 3)');

  await page.reload();
  await waitForHydration(page);
  await expect(callout).toContainText('Open <late>');
});

/** Opens a page with a card that takes its title from a variable. */
async function openCard(
  page: Page,
  request: APIRequestContext,
  { name, title }: { name: string; title: string },
) {
  await createAccount(
    page,
    `${name.toLowerCase()}-${crypto.randomUUID()}@example.test`,
    `${name} owner`,
  );
  const workspace = await createWorkspace(page, `${name} workspace`);
  const pageUrl = await createApplication(page, workspace, name);
  const projectId = /projects\/([\da-f-]{36})/.exec(page.url())![1]!;
  const token = await connectAgent(page, request);
  const call = (name: string, input: object = {}) =>
    toolAnswer(request, token, name, { projectId, ...input });
  const {
    apps: [app],
  } = await call('read_project');
  const { draftId } = await call('edit_app', { appId: app.id });
  const stock = await call('create_variable', {
    draftId,
    name: 'Stock',
    source: { type: 'value', value: title },
  });
  await call('create_variable', {
    draftId,
    name: 'Price',
    source: { type: 'value', value: 5 },
  });
  const hug = { mode: 'hug' };
  await call('edit_page', {
    draftId,
    pageId: app.pages[0].id,
    edits: [
      {
        do: 'add',
        elements: [
          {
            id: 'card',
            parentId: 'root',
            type: 'plugin',
            plugin: { name: 'Link card', author: 'Texivora' },
            props: { look: 'text' },
            data: {
              title: {
                variable: stock.variableId,
                column: stock.columns[0].key,
              },
            },
            width: hug,
            height: hug,
          },
          {
            id: 'note',
            parentId: 'root',
            type: 'text',
            variant: 'paragraph',
            text: 'Note: ',
            width: hug,
            height: hug,
          },
        ],
      },
    ],
  });
  await call('apply_draft', { draftId, requested: 'Save it' });

  await page.goto(pageUrl);
  await waitForHydration(page);
  const card = page
    .getByLabel('Page canvas', { exact: true })
    .locator('[data-element-type="plugin"]');
  await expect(card).toContainText(title);
  await card.click();

  return card;
}

test('shows what the first true rule about the data says', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  const card = await openCard(page, request, {
    name: 'Rules',
    title: 'Sold out',
  });
  await page.getByRole('button', { name: 'Take Title from data' }).click();
  await page.getByRole('option', { name: 'Conditions…' }).click();

  // The first rule starts with what the title showed, which it still does.
  const rules = page.getByRole('region', { name: 'Conditions for Title' });
  await expect(rules).toBeVisible();
  await expect(card).toContainText('Sold out');

  // The page follows each change, and waits while something is missing.
  const compare = rules.getByLabel('Compare with');
  const comparison = rules.getByRole('combobox', { name: 'Comparison' });
  await comparison.click();
  await page.getByRole('option', { name: 'contains', exact: true }).click();
  // The list gives the focus back as it closes, which would take the Enter.
  await expect(comparison).toBeFocused();
  await expect(
    rules.getByText('Enter what each rule compares with.'),
  ).toBeVisible();
  await expect(card).toContainText('Sold out');
  await compare.fill('sold');
  await compare.press('Enter');
  await rules.getByRole('combobox', { name: 'What rule 1 shows' }).click();
  await page.getByRole('option', { name: 'Set here', exact: true }).click();
  await expect(rules.getByText('Choose what each rule shows.')).toBeVisible();
  await expect(card).toContainText('Sold out');
  await rules.getByLabel('Title', { exact: true }).fill('Back in May');
  await rules.getByLabel('Title', { exact: true }).press('Tab');
  await expect(card).toContainText('Back in May');

  // Each change undoes by itself, which shows in the rules as well.
  await compare.fill('plenty');
  await compare.press('Enter');
  await expect(card).not.toContainText('Back in May');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(compare).toHaveValue('sold');
  await expect(card).toContainText('Back in May');

  // Rules also decide whether any element shows.
  const note = page
    .getByLabel('Page canvas', { exact: true })
    .locator('[data-element-id="note"]');
  await note.click();
  await page.getByRole('button', { name: 'Take Visible from data' }).click();
  await page.getByRole('option', { name: 'Conditions…' }).click();
  const shows = page.getByRole('region', { name: 'Conditions for Visible' });
  const limit = shows.getByLabel('Compare with');
  await shows.getByRole('button', { name: 'Value to look at: Yes' }).click();
  await page.getByRole('option', { name: 'Price', exact: true }).click();
  const compared = shows.getByRole('combobox', { name: 'Comparison' });
  await compared.click();
  await page.getByRole('option', { name: 'is more than', exact: true }).click();
  await expect(compared).toBeFocused();
  await limit.fill('9');
  await limit.press('Enter');
  await expect(note).toBeHidden();
  await limit.fill('0');
  await limit.press('Enter');
  await expect(note).toBeVisible();

  // And what a part of a text says.
  await page.getByRole('tab', { name: 'Insert value', exact: true }).click();
  await page.getByRole('option', { name: 'Conditions…' }).click();
  const says = page.getByRole('region', { name: 'Conditions for Text' });
  await says.getByRole('button', { name: 'Value to look at: No text' }).click();
  await page.getByRole('option', { name: 'Stock', exact: true }).click();
  await says.getByLabel('Text', { exact: true }).fill('ask us');
  await says.getByLabel('Text', { exact: true }).press('Tab');
  await expect(note).toContainText('Note: ask us');
});

test('takes what a link says about itself, also in a rule', async ({
  page,
  request,
}) => {
  test.setTimeout(120000);
  // No link, so that nothing asks the internet.
  const card = await openCard(page, request, {
    name: 'Previews',
    title: 'No link',
  });
  const take = page.getByRole('button', { name: 'Take Title from data' });
  const other = page.getByRole('option', { name: 'Link preview…' });
  const variable = page.getByRole('option', { name: 'Stock', exact: true });
  await take.click();
  await other.click();
  const preview = page.getByRole('region', { name: 'Link preview for Title' });
  await preview.getByRole('button', { name: 'Link', exact: true }).click();
  await variable.click();
  await expect(
    page.getByRole('button', { name: 'Change Preview title of Title' }),
  ).toBeVisible();
  await expect(card).not.toContainText('No link');

  // As it closes, it takes the focus back, which would close the next one.
  await expect(page.getByRole('listbox')).toHaveCount(0);

  // A rule can give the same, set up without leaving the rule.
  await take.click();
  await page.getByRole('option', { name: 'Conditions…' }).click();
  const rules = page.getByRole('region', { name: 'Conditions for Title' });
  await rules.getByRole('button', { name: /^Value to show/ }).click();
  await page.getByRole('combobox', { name: 'Part of the preview' }).click();
  await page.getByRole('option', { name: 'Description', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(
    rules.getByRole('button', { name: 'Value to show: Preview description' }),
  ).toBeVisible();
});
