import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  selectedNodeId,
  showProjectTools,
} from './helpers';

// The sidebar adds pages in every canvas view.
async function addPage(page: Page, name: string) {
  await showProjectTools(page);
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('button', { name: 'Add page', exact: true })
    .click();
  await page.getByLabel('New page name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'New page', exact: true }),
  ).toHaveCount(0);
  // The overlay keeps intercepting pointer input until its exit animation ends.
  await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(0);
}

async function setup(page: Page) {
  await createAccount(
    page,
    `landing-${crypto.randomUUID()}@example.test`,
    'Landing owner',
  );
  const workspace = await createWorkspace(page, 'Landing studio');
  await createApplication(page, workspace, 'Landing website');
  await expect(page.getByLabel('Page canvas', { exact: true })).toBeVisible();

  return new URL(page.url()).pathname;
}

test('each page keeps its undo history and zoom while switching pages', async ({
  page,
}) => {
  test.setTimeout(90000);
  await setup(page);
  await addPage(page, 'About');

  async function switchTo(name: string) {
    await page
      .getByRole('button', { name: 'Switch page', exact: true })
      .click();
    await page.getByRole('menuitem', { name, exact: true }).click();
    await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
      name,
    );
  }

  async function zoomTo(level: string) {
    await page
      .getByRole('combobox', { name: 'Canvas zoom', exact: true })
      .click();
    await page.getByRole('option', { name: level, exact: true }).click();
  }

  const zoom = page.getByRole('combobox', { name: 'Canvas zoom', exact: true });
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await switchTo('Home');
  await placeElement(page, 'Rectangle', 80, 80, 200, 120);
  const id = (await selectedNodeId(page))!;
  await zoomTo('50%');
  await switchTo('About');
  await expect(undo).toBeDisabled();
  await zoomTo('200%');
  await switchTo('Home');
  await expect(zoom).toHaveText('50%');
  await expect(undo).toBeEnabled();
  const element = page
    .getByLabel('Page canvas', { exact: true })
    .locator(`[data-element-id="${id}"]`);
  await expect(element).toHaveCount(1);

  // Drawing can take more than one step; undo them all.
  while (await undo.isEnabled()) {
    await undo.click();
  }

  await expect(element).toHaveCount(0);
  await switchTo('About');
  await expect(zoom).toHaveText('200%');
});
