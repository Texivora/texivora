import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  pageAction,
  placeElement,
  selectedNodeId,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('application pages edit, reorder, reload and preserve data across profiles', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `editor-${crypto.randomUUID()}@example.test`,
    'Editor owner',
  );
  const workspace = await createWorkspace(page, 'Editor workspace');
  const url = await createApplication(page, workspace, 'My application');
  await expect(page).toHaveURL(
    /\/projects\/[0-9a-f-]+\/apps\/[0-9a-f-]+\/pages\/[0-9a-f-]+$/,
  );
  await expect(page.getByRole('form', { name: 'Page editor' })).toBeVisible();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await placeElement(page, 'Rectangle', 40, 40, 400, 250);
  const containerId = await selectedNodeId(page);
  await placeElement(page, 'Text', 70, 70, 240, 70);
  await page.getByLabel('Text content').fill('Hello <b>world</b>');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await expect(
    canvas.getByText('Hello <b>world</b>', { exact: true }),
  ).toBeVisible();
  await expect(canvas.locator('b')).toHaveCount(0);
  await page.getByLabel('Text content').fill('Welcome to our app');
  await page
    .getByRole('radiogroup', { name: 'Text style' })
    .getByRole('radio', { name: 'Heading', exact: true })
    .click();
  await placeElement(page, 'Rectangle', 70, 170, 160, 50);
  const buttonId = await selectedNodeId(page);
  await page.getByLabel('Shape text').fill('Get started');
  await page.getByRole('button', { name: 'Move element up' }).click();
  await expect(
    canvas
      .locator(`[data-element-id="${containerId}"] > div > [data-element-id]`)
      .first(),
  ).toHaveAttribute('data-element-id', buttonId!);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(
    canvas.getByRole('heading', { name: 'Welcome to our app' }),
  ).toBeVisible();
  await expect(canvas.getByText('Get started', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Preview page' }).click();
  await expect(
    page.getByRole('complementary', { name: 'Element inspector' }),
  ).toHaveCount(0);
  await page.goBack();
  await expect(
    page.getByRole('complementary', { name: 'Element inspector' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Remove element' }).click();
  await expect(canvas.getByText('Get started', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('page-editor.png') });
  await expect(
    canvas.getByRole('heading', { name: 'Welcome to our app' }),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).pathname)
    .toBe(new URL(url, page.url()).pathname);
});

test('page drafts survive settings and reject stale saves from another tab', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `editor-conflict-${crypto.randomUUID()}@example.test`,
    'Page owner',
  );
  const workspace = await createWorkspace(page, 'Draft workspace');
  const homeUrl = await createApplication(page, workspace, 'Draft project');
  const otherContext = await browser.newContext({
    storageState: await page.context().storageState(),
  });
  const other = await otherContext.newPage();

  try {
    await other.goto(homeUrl);
    await waitForHydration(other);
    await placeElement(page, 'Text', 70, 70, 240, 70);
    await page.getByLabel('Text content').fill('Saved from the first tab');
    await page.getByRole('button', { name: 'Save page', exact: true }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await dismissPublishOffer(page);
    await placeElement(other, 'Text');
    await other.getByLabel('Text content').fill('Stale draft');
    await other.getByRole('button', { name: 'Save page', exact: true }).click();
    await expect(other.getByRole('alert')).toContainText('This page changed');
    await other.getByRole('button', { name: 'Reload saved page' }).click();
    await expect(
      other.getByLabel('Page canvas').getByText('Saved from the first tab'),
    ).toBeVisible();
    await expect(other.getByText('Saved', { exact: true })).toBeVisible();
  } finally {
    await otherContext.close();
  }

  // The header opens the same dialog, and Cancel clears what was typed.
  const newPageLink = page.getByRole('link', { name: 'New page', exact: true });
  await newPageLink.hover();
  await expect(page.getByRole('tooltip')).toContainText('New page in');
  await newPageLink.click();
  const newPage = page.getByRole('dialog', { name: 'New page', exact: true });
  await expect(newPage).toBeVisible();
  await page.getByLabel('New page name', { exact: true }).fill('Draft');
  await newPage.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(newPage).toBeHidden();
  await expect(page).not.toHaveURL(/panel=new-page/);

  await showProjectTools(page);
  await page.getByRole('button', { name: 'Add page', exact: true }).click();
  await expect(page).toHaveURL(/panel=new-page/);
  await expect(page.getByLabel('New page name', { exact: true })).toHaveValue(
    '',
  );
  await page.getByLabel('New page name', { exact: true }).fill('About');
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About',
  );
  const aboutUrl = new URL(page.url()).pathname;
  expect(aboutUrl).not.toBe(homeUrl);
  await page.getByLabel('Page name', { exact: true }).fill('About us');
  await pageAction(page, 'Manage project');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => new URL(page.url()).pathname).toBe(aboutUrl);
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About us',
  );
  await pageAction(page, 'Share project');
  await expect(
    page.getByRole('dialog', { name: 'Share project', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect.poll(() => new URL(page.url()).pathname).toBe(aboutUrl);
  await showProjectTools(page);
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expect(page.getByRole('alertdialog')).toContainText(
    'Discard unsaved page changes?',
  );
  await page.getByRole('button', { name: 'Stay', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About us',
  );
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await showProjectTools(page);
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await showProjectTools(page);
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('link', { name: 'About us', exact: true })
    .click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About us',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('main', { name: 'Builder unavailable on mobile' }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath('page-editor-mobile.png'),
  });
});
