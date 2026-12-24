import { expect, type Page, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  showProjectTools,
  waitForHydration,
} from './helpers';

function status(page: Page) {
  return page.getByTestId('autosave-status');
}

async function start(page: Page, name: string) {
  await createAccount(
    page,
    `autosave-${crypto.randomUUID()}@example.test`,
    'Autosave owner',
    { autosave: true },
  );
  const workspace = await createWorkspace(page, 'Autosave workspace');

  return createApplication(page, workspace, name);
}

test('edits save on their own and go live only when published', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const home = await start(page, 'Autosaved');
  await expect(status(page)).toHaveText('Saved');
  await expect(
    page.getByRole('button', { name: 'Save page', exact: true }),
  ).toHaveCount(0);

  await placeElement(page, 'Text', 60, 60, 320, 60);
  await page.getByLabel('Text content').fill('First words');
  await expect(status(page)).toHaveText('Saving…');
  await expect(status(page)).toHaveText('Saved');
  // Saving keeps what is selected, and does not offer publishing.
  await expect(page.getByLabel('Text content')).toHaveValue('First words');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByLabel('Page canvas').getByText('First words'),
  ).toBeVisible();

  // Publishing with auto publish on saves what was just edited first.
  await page.locator('[data-element-type="text"]').click();
  await page.getByLabel('Text content').fill('Published words');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `auto-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(site.getByText('Published words')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // Auto publish leaves an autosave alone.
  await page.getByLabel('Text content').fill('Unfinished words');
  await expect(status(page)).toHaveText('Saving…');
  await expect(status(page)).toHaveText('Saved');
  await page
    .getByRole('button', { name: 'Publish (auto publish is on)' })
    .click();
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await expect(
    dialog.getByRole('link', { name: 'Releases 1', exact: true }),
  ).toBeVisible();
  await site.reload();
  await expect(site.getByText('Published words')).toBeVisible();
  await page.keyboard.press('Escape');

  // Leaving at once saves instead of asking.
  await showProjectTools(page);
  await page.getByRole('button', { name: 'Add page', exact: true }).click();
  await page.getByLabel('New page name', { exact: true }).fill('About');
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  const name = page.getByLabel('Page name', { exact: true });
  await expect(name).toHaveValue('About');
  await name.fill('About us');
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(home);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(
    page
      .getByRole('navigation', { name: 'Pages', exact: true })
      .getByRole('link', { name: 'About us', exact: true }),
  ).toBeVisible();
});

test('autosave keeps edits made while it saves, waits offline and stops at a conflict', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  const home = await start(page, 'Interrupted');
  await placeElement(page, 'Text', 60, 60, 320, 60);
  const text = page.getByLabel('Text content');
  await expect(status(page)).toHaveText('Saved');

  // Hold a save open while more is typed.
  let release = () => {};

  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let holding = false;
  await page.route('**/*', async (route) => {
    if (!holding && route.request().postData()?.includes('Typed before')) {
      holding = true;
      await held;
    }

    await route.continue();
  });
  await text.fill('Typed before');
  await expect.poll(() => holding).toBe(true);
  await text.fill('Typed while saving');
  release();
  await expect(status(page)).toHaveText('Saved', { timeout: 15_000 });
  await expect(text).toHaveValue('Typed while saving');
  await page.unroute('**/*');

  await context.setOffline(true);
  await text.fill('Typed offline');
  await expect(
    page.getByRole('button', { name: 'Not saved', exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(status(page)).toHaveText('Saved');

  // Another tab saves this page; this one must not save over it.
  const other = await context.newPage();
  await other.goto(home);
  await waitForHydration(other);
  await other.locator('[data-element-type="text"]').click();
  await other.getByLabel('Text content').fill('From the other tab');
  await expect(status(other)).toHaveText('Saving…');
  await expect(status(other)).toHaveText('Saved');
  await text.fill('Too late');
  await expect(page.getByRole('alert')).toContainText('This page changed');
  await page.getByRole('button', { name: 'Reload saved page' }).click();
  await expect(
    page.getByLabel('Page canvas').getByText('From the other tab'),
  ).toBeVisible();
  await expect(status(page)).toHaveText('Saved');
});

test('closing a tab without saving throws its edits away', async ({ page }) => {
  const home = await start(page, 'Thrown away');
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Kept words');
  await expect(status(page)).toHaveText('Saving…');
  await expect(status(page)).toHaveText('Saved');

  await page.route('**/*', (route) =>
    route.request().postData()?.includes('Unwanted words')
      ? route.abort()
      : route.continue(),
  );
  await page.getByLabel('Text content').fill('Unwanted words');
  await expect(
    page.getByRole('button', { name: 'Not saved', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close Home tab' }).click();
  const discard = page.getByRole('button', { name: 'Discard and close' });
  await expect(discard).toBeVisible();
  // Saving would work again from here.
  await page.unroute('**/*');
  await discard.click();
  await expect(status(page)).toHaveCount(0);

  await page.goto(home);
  await waitForHydration(page);
  await expect(page.locator('[data-element-type="text"]')).toHaveText(
    'Kept words',
  );
});

test('turning autosave off brings the Save button back', async ({ page }) => {
  await start(page, 'By hand');
  await expect(status(page)).toBeVisible();
  const editor = page.url();
  await page.goto(`${new URL(editor).pathname}?settings=appearance`);
  await waitForHydration(page);
  const setting = page.getByRole('switch', { name: 'Autosave', exact: true });
  await setting.click();
  await expect(setting).not.toBeChecked();
  // Enabled again once the choice is saved.
  await expect(setting).toBeEnabled();
  await page.goto(editor);
  await waitForHydration(page);
  await placeElement(page, 'Text');
  await expect(
    page.getByRole('button', { name: 'Save page', exact: true }),
  ).toBeEnabled();
  await expect(status(page)).toHaveCount(0);
});
