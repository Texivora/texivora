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

test.use({
  actionTimeout: 15000,
  viewport: { width: 1440, height: 900 },
});

test('a page made for each item is published for the live ones, linked from their list', async ({
  page,
  context,
}) => {
  test.setTimeout(150000);
  await createAccount(
    page,
    `item-pages-${crypto.randomUUID()}@example.test`,
    'Blog owner',
  );
  const workspace = await createWorkspace(page, 'Blog workspace');
  const homeUrl = await createApplication(page, workspace, 'Blog');

  // A collection with samples, and one published item.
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
  const posts = page.getByRole('region', { name: 'Posts', exact: true });
  await expect(posts.getByRole('link', { name: 'New item' })).toBeVisible();
  await chooseDataEnvironment(page, 'Live');
  await posts.getByRole('link', { name: 'New item' }).click();
  const item = page.getByRole('complementary', { name: 'New Posts item' });
  await item.getByLabel('Title (required)').fill('Real post');
  await item.getByRole('button', { name: 'Save and publish' }).click();
  await page
    .getByRole('alertdialog', { name: 'Edit live data?' })
    .getByRole('button', { name: 'Continue editing live data' })
    .click();
  await expect(
    page
      .getByRole('complementary', { name: 'Real post' })
      .getByText('Published', { exact: true }),
  ).toBeVisible();

  // Home has no choice to make: it is one page.
  await page.goto(homeUrl);
  await waitForHydration(page);
  const publishAs = page.getByRole('combobox', {
    name: 'Publish as',
    exact: true,
  });
  await expect(page.getByLabel('Search title')).toBeVisible();
  await expect(publishAs).toHaveCount(0);

  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'New page', exact: true }).click();
  await page.getByLabel('New page name', { exact: true }).fill('Post');
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'New page', exact: true }),
  ).toHaveCount(0);
  await publishAs.click();
  await page
    .getByRole('option', { name: 'A page for each of Posts', exact: true })
    .click();
  const showing = page.getByRole('combobox', { name: 'Showing', exact: true });
  await expect(showing).toBeVisible();

  // The page reads its item like any other value, tried with a sample.
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await placeElement(page, 'Text', 60, 60, 400, 70);
  await canvas.locator('[data-element-type="text"]').dblclick();
  await page.keyboard.press('ControlOrMeta+a');
  await page
    .getByRole('toolbar', { name: 'Element actions', exact: true })
    .getByRole('tab', { name: 'Insert value', exact: true })
    .click();
  await page.getByRole('option', { name: 'Title', exact: true }).click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // With nothing on the page selected, the inspector is about the page.
  await canvas.locator('[data-element-id="root"]').click();
  await showing.click();
  await page.getByRole('option', { name: 'Title 2', exact: true }).click();
  await expect(canvas.getByText('Title 2')).toBeVisible();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // A list on Home whose items open their own pages.
  await page.goto(homeUrl);
  await waitForHydration(page);
  await page
    .getByRole('toolbar', { name: 'Canvas tools', exact: true })
    .getByRole('button', { name: 'Collection', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Show a collection', exact: true })
    .getByRole('button', { name: 'Posts', exact: true })
    .click();
  await expect(canvas.getByText('Title 1', { exact: true })).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Go to page', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Destination page', exact: true })
    .click();
  await page.getByRole('option', { name: 'Post', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const slug = `blog-${crypto.randomUUID().slice(0, 8)}`;
  const siteUrl = `http://${slug}.localhost:${new URL(sitesOrigin).port}`;
  await page.getByRole('button', { name: /^Publish/ }).click();
  const publish = page.getByRole('dialog', { name: 'Publish' });
  await publish.getByLabel('Site address').fill(slug);
  await publish.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  const site = await context.newPage();
  await site.goto(siteUrl);
  await site.getByRole('link', { name: 'Real post', exact: true }).click();
  await expect(site).toHaveURL(`${siteUrl}/posts/real-post/`);
  await expect(site.getByText('Real post')).toBeVisible();

  // An item that is not published has no page.
  const missing = await site.goto(`${siteUrl}/posts/title-1/`);
  expect(missing!.status()).toBe(404);
});
