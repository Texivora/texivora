import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
} from './helpers';

test('a custom state is designed on its own, and Automatic follows its condition', async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `states-${crypto.randomUUID()}@example.test`,
    'States owner',
  );
  const workspace = await createWorkspace(page, 'States workspace');
  await createApplication(page, workspace, 'Stateful page');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
  });
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const switcher = page.getByRole('button', {
    name: 'Element state',
    exact: true,
  });

  // The page starts with no states, so there is nothing to switch.
  await expect(switcher).toHaveCount(0);
  await inspector.getByRole('combobox', { name: 'Add state' }).click();
  await page.getByRole('option', { name: 'Custom state', exact: true }).click();
  const name = inspector.getByLabel('Name of Custom state state');
  await name.fill('Signed in');
  await name.blur();
  await inspector
    .getByRole('button', { name: 'Design Signed in', exact: true })
    .click();
  await expect(switcher).toContainText('Signed in');

  // Added while designing the state, it shows only in that state.
  await placeElement(page, 'Text', 50, 60, 300, 70);
  await page.getByLabel('Text content', { exact: true }).fill('Welcome back');
  const welcome = canvas.getByText('Welcome back', { exact: true });
  await expect(welcome).toBeVisible();
  await expect(
    inspector.getByRole('combobox', { name: 'Show in' }),
  ).toContainText('Page: Signed in');

  // Its condition starts false, so Automatic shows the page without it.
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Automatic', exact: true })
    .click();
  await expect(switcher).toContainText('Automatic');
  await expect(welcome).toBeHidden();
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Signed in', exact: true })
    .click();
  await expect(welcome).toBeVisible();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Automatic', exact: true })
    .click();
  await page.reload();
  await expect(switcher).toContainText('Automatic');
  await expect(welcome).toBeHidden();
});
