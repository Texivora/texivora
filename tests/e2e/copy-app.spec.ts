import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  pageWidth,
  placeElement,
  showProjectTools,
} from './helpers';

test('an owner starts a mobile app as a copy of the web app', async ({
  page,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `copy-app-${crypto.randomUUID()}@example.test`,
    'Copy app owner',
  );
  const workspace = await createWorkspace(page, 'Copy app workspace');
  await createApplication(page, workspace, 'Copy app', 'website');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');

  await placeElement(page, 'Text', 60, 60, 320, 80);
  await expect(canvas.getByText('New text', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Add to project' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Add to project' });
  await dialog.getByRole('radio', { name: 'Mobile app', exact: true }).click();
  await dialog.getByRole('combobox', { name: 'Start from' }).click();
  await page
    .getByRole('option', { name: 'A copy of Web app', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('Copied Web app', { exact: true })).toBeVisible();

  // The copy is a phone app with the web page's content.
  await expect(
    page
      .getByRole('radiogroup', { name: 'Size class' })
      .getByRole('radio', { name: 'Phone (designed for)' }),
  ).toBeChecked();
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(canvas.getByText('New text', { exact: true })).toBeVisible();
});
