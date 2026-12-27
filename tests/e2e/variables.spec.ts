import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('a scoped variable links text, formats its value, and keeps the placeholder', async ({
  page,
}) => {
  test.setTimeout(180000);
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
  const canvas = page.getByLabel('Page canvas', { exact: true });
  // Words are typed on the canvas, and a value goes in where the caret is.
  await canvas.locator('[data-element-type="text"]').dblclick();
  await page.keyboard.type('Hello !');
  await page.keyboard.press('ArrowLeft');
  const actions = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  await actions.getByRole('tab', { name: 'Insert value', exact: true }).click();
  await page.getByRole('option', { name: 'person', exact: true }).click();
  await expect(
    canvas.getByText('Hello Ada Lovelace!', { exact: true }),
  ).toBeVisible();
  // The element's own words are what Placeholders shows.
  await page.getByLabel('Text content', { exact: true }).fill('Placeholder');
  await canvas
    .getByRole('button', { name: 'Value person › person', exact: true })
    .click();
  const settings = page.getByRole('dialog', {
    name: 'Linked value',
    exact: true,
  });
  // Text is offered text choices only.
  await expect(
    settings.getByRole('combobox', { name: 'Date format', exact: true }),
  ).toHaveCount(0);
  await settings
    .getByRole('combobox', { name: 'Letter case', exact: true })
    .click();
  await page.getByRole('option', { name: 'UPPERCASE', exact: true }).click();
  // Closed first, so the double-click below starts from the text alone.
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  // Linked text keeps taking words, even double-clicked on its value.
  await canvas
    .getByRole('button', { name: 'Value person › person', exact: true })
    .dblclick();
  await page.keyboard.press('End');
  await page.keyboard.type(' Bye');
  await page.keyboard.press('Escape');
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await expect(canvas.getByText('Placeholder', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Placeholders', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  // Linked, the text has a Loading state with no setup: a skeleton, or an
  // indicator with an icon of its choice.
  await canvas.locator('[data-element-type="text"]').click();
  await actions.getByRole('tab', { name: 'States', exact: true }).click();
  const states = page.getByRole('dialog', { name: 'States', exact: true });
  await states.getByRole('option', { name: /^Loading/ }).click();
  await expect(
    page.getByRole('button', { name: 'Element state', exact: true }),
  ).toContainText('Loading');
  await expect(
    canvas.locator('[data-element-type="text"] [data-skeleton]'),
  ).toBeVisible();
  await states.getByRole('combobox', { name: 'Loader', exact: true }).click();
  await page
    .getByRole('option', { name: 'Loading indicator', exact: true })
    .click();
  await expect(
    canvas.locator('[data-loading-indicator="spinner"]'),
  ).toBeVisible();
  await states.getByRole('radio', { name: 'Hourglass', exact: true }).click();
  await expect(
    canvas.locator('[data-loading-indicator="hourglass"]'),
  ).toBeVisible();
  await states
    .getByRole('button', { name: 'Follow data', exact: true })
    .click();
  await expect(canvas.locator('[data-loading-indicator]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Unlinking keeps the words the values show.
  await actions
    .getByRole('button', { name: 'Unlink values', exact: true })
    .click();
  await expect(canvas.locator('[data-value-chip]')).toHaveCount(0);
  await expect(
    canvas.getByText('Hello ADA LOVELACE! Bye', { exact: true }),
  ).toBeVisible();
  await showProjectTools(page);
  await page
    .getByRole('link', { name: 'person settings', exact: true })
    .dragTo(canvas.locator('[data-element-type="text"]'));
  await expect(
    canvas.getByRole('button', { name: 'Value person › person', exact: true }),
  ).toBeVisible();
});
