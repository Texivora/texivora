import { expect, type Page, test } from '@playwright/test';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

/** Starts a collection from a preset, keeping the preset's name. */
async function newCollection(page: Page, preset: string) {
  await page.getByRole('link', { name: 'New collection' }).click();
  const dialog = page.getByRole('dialog', { name: 'New collection' });
  await dialog.getByRole('combobox', { name: 'Start from' }).click();
  await page.getByRole('option', { name: preset }).click();

  return dialog;
}

test('a post points at a team member, who cannot be deleted while it does', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `reference-fields-${crypto.randomUUID()}@example.test`,
    'Reference fields owner',
  );
  const workspace = await createWorkspace(page, 'References workspace');
  await createApplication(page, workspace, 'References app');
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Data', exact: true })
    .click();

  const team = await newCollection(page, 'Team members');
  await team.getByRole('button', { name: 'Create collection' }).click();
  await expect(team).toHaveCount(0);
  await chooseDataEnvironment(page, 'Live');
  const members = page.getByRole('region', { name: 'Team members' });
  await members.getByRole('link', { name: 'New item' }).click();
  const member = page.getByRole('complementary', {
    name: 'New Team members item',
  });
  await member.getByLabel('Name (required)').fill('Ada Lovelace');
  await member.getByRole('button', { name: 'Save', exact: true }).click();
  await page
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  await page
    .getByRole('complementary', { name: 'Ada Lovelace' })
    .getByRole('button', { name: 'Close item' })
    .click();

  // A reference field names the collection it points at.
  const posts = await newCollection(page, 'Posts');
  await posts.getByRole('button', { name: 'Add field' }).click();
  await posts.getByRole('textbox', { name: 'Field 5 name' }).fill('Author');
  await posts.getByRole('combobox', { name: 'Field 5 type' }).click();
  await page.getByRole('option', { name: 'Reference' }).click();
  await posts.getByRole('button', { name: 'Create collection' }).click();
  await expect(posts.getByRole('alert')).toContainText('Choose a collection.');
  await posts.getByRole('combobox', { name: 'Field 5 collection' }).click();
  await page.getByRole('option', { name: 'Team members' }).click();
  await posts.getByRole('button', { name: 'Create collection' }).click();
  await expect(posts).toHaveCount(0);

  // The item form finds the member by searching, and the table shows them.
  const postsView = page.getByRole('region', { name: 'Posts' });
  await postsView.getByRole('link', { name: 'New item' }).click();
  const post = page.getByRole('complementary', { name: 'New Posts item' });
  await post.getByLabel('Title (required)').fill('Hello');
  await post.getByRole('combobox', { name: 'Author' }).click();
  await page.getByRole('combobox', { name: 'Search Team members' }).fill('ada');
  await page.getByRole('option', { name: 'Ada Lovelace' }).click();
  await expect(post.getByRole('combobox', { name: 'Author' })).toHaveText(
    'Ada Lovelace',
  );
  await post.getByRole('button', { name: 'Save', exact: true }).click();
  await page
    .getByRole('complementary', { name: 'Hello' })
    .getByRole('button', { name: 'Close item' })
    .click();
  await expect(
    postsView
      .getByRole('table', { name: 'Posts items' })
      .getByRole('row')
      .nth(1),
  ).toContainText('Ada Lovelace');

  // The radial Join option follows a relationship and creates an editable node.
  await page.getByRole('button', { name: 'Query', exact: true }).click();
  await page.getByRole('button', { name: 'Maximize query dock' }).click();
  const query = page.getByRole('region', { name: 'Query', exact: true });
  await query.getByRole('combobox', { name: 'Collection' }).click();
  await page.getByRole('option', { name: 'Posts', exact: true }).click();
  await query.getByRole('button', { name: 'Add step after Source' }).click();
  const chooser = page.getByRole('menu', { name: 'Choose a query step' });
  await chooser.getByRole('menuitem', { name: 'Join', exact: true }).hover();
  const relationships = page.getByRole('menu', {
    name: 'Choose a relationship',
  });
  await relationships.getByRole('menuitem', { name: /Author/ }).click();
  await expect(chooser).toHaveCount(0);
  await expect(
    query.getByRole('complementary', { name: 'Join', exact: true }),
  ).toBeVisible();
  await expect(
    query.getByRole('region', { name: 'Results', exact: true }),
  ).toContainText('Ada Lovelace');
  await page.getByRole('button', { name: 'Restore query dock' }).click();
  await page.getByRole('button', { name: 'Close query dock' }).click();
  await expect(
    page.getByRole('region', { name: 'Query workbench' }),
  ).toHaveCount(0);

  // Team members cannot go while Posts point at it.
  await page
    .getByRole('navigation', { name: 'Collections' })
    .getByRole('link', { name: 'Team members' })
    .click();
  await members.getByRole('link', { name: 'Fields' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit Team members' });
  await edit.getByRole('button', { name: 'Delete collection' }).click();
  await edit.getByRole('button', { name: 'Delete with its items' }).click();
  await expect(edit.getByRole('alert')).toContainText(
    'Reference fields of Posts point at this collection.',
  );
});
