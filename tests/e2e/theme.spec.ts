import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
} from './helpers';

test('an owner edits, keeps, saves and publishes the project theme', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `theme-${crypto.randomUUID()}@example.test`,
    'Theme owner',
  );
  const workspace = await createWorkspace(page, 'Theme workspace');
  await createApplication(page, workspace, 'Theme test');

  // Publish first, so a saved theme counts as a change to publish.
  await page.keyboard.press('Control+Alt+p');
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel('Site address')
    .fill(`theme-${crypto.randomUUID().slice(0, 8)}`);
  await dialog.getByRole('switch', { name: 'Auto publish' }).click();
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await showProjectTools(page);
  await page.getByRole('link', { name: 'Theme', exact: true }).click();
  await expect(page).toHaveURL(/\/theme$/);
  const preview = page.getByRole('figure', { name: 'Light preview' });
  const button = preview.locator('[data-preview="button"]');
  await expect(button).toHaveCSS('background-color', 'rgb(79, 70, 229)');

  // Primary is the fifth color. The preview follows as it is typed.
  const primary = page.getByLabel('Color 5 light', { exact: true });
  await expect(page.getByLabel('Color 5 name')).toHaveValue('Primary');
  await primary.fill('#ff0000');
  await expect(button).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  const save = page.getByRole('button', { name: 'Save theme' });
  await expect(save).toBeEnabled();

  // The draft lasts across a reload until it is saved.
  await page.reload();
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await page.reload();
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeDisabled();

  // Randomizing rerolls values and keeps names; discarding returns to the save.
  await page.getByRole('button', { name: 'Randomize' }).click();
  await expect(page.getByLabel('Color 5 name')).toHaveValue('Primary');
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeDisabled();

  // The canvases show dark colors from the header, and the choice is kept
  // in the address.
  await page.getByRole('link', { name: 'Show dark colors' }).click();
  await expect(page).toHaveURL(/scheme=dark/);
  await expect(
    page.getByRole('link', { name: 'Show light colors' }),
  ).toBeVisible();

  // The saved theme is newer than the live release.
  await page.keyboard.press('Control+Alt+p');
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Publish changes' }).click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // From a page, the theme opens beside it, showing its preview until
  // one click opens the editor.
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expect(page).toHaveURL(/\/pages\//);
  await page
    .getByRole('link', { name: 'Theme', exact: true })
    .click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Open in split view', exact: true })
    .click();
  const right = page.getByRole('region', { name: 'Right pane', exact: true });
  await expect(right).toContainText('Project theme');
  await expect(
    right.getByRole('figure', { name: 'Dark preview' }),
  ).toBeVisible();
  await right.getByRole('button', { name: 'Edit the theme' }).click();
  await expect(right.getByLabel('Color 5 light', { exact: true })).toHaveValue(
    '#ff0000',
  );
});
