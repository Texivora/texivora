import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  chooseDataEnvironment,
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('a published site shows published items, never samples, and follows them', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `published-data-${crypto.randomUUID()}@example.test`,
    'Content owner',
  );
  const workspace = await createWorkspace(page, 'Content workspace');
  const pageUrl = await createApplication(page, workspace, 'Blog');

  // A collection, which starts with development samples.
  await showProjectTools(page);
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await tools.getByRole('link', { name: 'Data', exact: true }).click();
  await page.getByRole('link', { name: 'New collection', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'New collection', exact: true })
    .getByRole('button', { name: 'Create collection', exact: true })
    .click();
  const posts = page.getByRole('region', { name: 'Posts', exact: true });
  await expect(posts.getByRole('link', { name: 'New item' })).toBeVisible();
  const dataUrl = page.url();

  // A component filled from it.
  await page.goto(pageUrl);
  await waitForHydration(page);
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
  await dialog.getByLabel('Name', { exact: true }).fill('All posts');
  await dialog
    .getByRole('button', { name: 'Create variable', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await placeElement(page, 'Text', 60, 60, 200, 40);
  await actions
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await actions
    .getByRole('link', { name: 'Edit component', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Save component', exact: true }),
  ).toBeVisible();
  await canvas.locator('[data-element-type="text"]').click();
  await actions.getByRole('button', { name: 'Props', exact: true }).click();
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await props
    .getByRole('button', { name: 'Create a prop', exact: true })
    .click();
  await props
    .getByRole('textbox', { name: 'New prop name', exact: true })
    .fill('Title');
  await props.getByRole('button', { name: 'Add prop', exact: true }).click();
  await props.getByRole('button', { name: 'Use on selected element' }).click();
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Save component', exact: true })
    .click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await canvas.locator('[data-element-type="component"]').click();
  await actions.getByRole('button', { name: 'Fill from', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Fill from', exact: true })
    .getByRole('combobox', { name: 'Fill from variable', exact: true })
    .click();
  await page.getByRole('option', { name: 'All posts', exact: true }).click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // Published, the site has none of the samples the canvas shows.
  const slug = `blog-${crypto.randomUUID().slice(0, 8)}`;
  await page.getByRole('link', { name: /^Publish/ }).click();
  const publish = page.getByRole('dialog', { name: 'Publish' });
  await publish.getByLabel('Site address').fill(slug);
  await publish.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(site.locator('.page')).toBeVisible();
  await expect(site.getByText(/^Title/)).toHaveCount(0);

  // Publishing an item updates the site without publishing it again.
  await page.goto(dataUrl);
  await waitForHydration(page);
  await chooseDataEnvironment(page, 'Live');
  await posts.getByRole('link', { name: 'New item' }).click();
  await page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByLabel('Title (required)')
    .fill('Real post');
  await page
    .getByRole('complementary', { name: 'New Posts item' })
    .getByRole('button', { name: 'Save and publish' })
    .click();
  await page
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  await expect(
    page
      .getByRole('complementary', { name: 'Real post' })
      .getByText('Published', { exact: true }),
  ).toBeVisible();
  await site.reload();
  await expect(site.getByText('Real post', { exact: true })).toBeVisible();
});
