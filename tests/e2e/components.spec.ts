import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
} from './helpers';

test('a component’s main design reaches every copy, and each copy keeps its props', async ({
  page,
}) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `components-${crypto.randomUUID()}@example.test`,
    'Components owner',
  );
  const workspace = await createWorkspace(page, 'Components workspace');
  await createApplication(page, workspace, 'Component page');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const bar = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  const copies = canvas.locator('[data-element-type="component"]');

  // A text becomes a component, and a copy takes its place.
  await placeElement(page, 'Text', 50, 60, 300, 70);
  await page.getByLabel('Text content', { exact: true }).fill('Hello');
  await bar
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await expect(copies).toHaveCount(1);
  await expect(copies.first()).toContainText('Hello');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // In its main design, the text becomes a prop.
  await bar.getByRole('link', { name: 'Edit component', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Save component', exact: true }),
  ).toBeVisible();
  await canvas.locator('[data-element-type="text"]').click();
  await bar.getByRole('button', { name: 'Props', exact: true }).click();
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await props.getByRole('combobox', { name: 'Text', exact: true }).click();
  await page.getByRole('option', { name: 'New prop', exact: true }).click();
  await expect(props.getByLabel('Prop name', { exact: true })).toHaveValue(
    'Text',
  );
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Save component', exact: true })
    .click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // Back on the page, a second copy says something else.
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await expect(copies).toHaveCount(1);
  await canvas.locator('[data-element-id="root"]').click({
    position: { x: 10, y: 10 },
  });
  await page.getByRole('button', { name: 'Components', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Components', exact: true })
    .getByRole('button', { name: 'Component', exact: true })
    .click();
  await expect(copies).toHaveCount(2);
  await bar.getByRole('button', { name: 'Props', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Component', exact: true })
    .getByLabel('Text', { exact: true })
    .fill('World');
  await page.keyboard.press('Escape');
  await expect(copies.nth(0)).toContainText('Hello');
  await expect(copies.nth(1)).toContainText('World');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The main design gains a second text, which every copy shows with its
  // own value.
  await copies.first().click();
  await bar.getByRole('link', { name: 'Edit component', exact: true }).click();
  await canvas.locator('[data-element-type="text"]').click();
  await page.keyboard.press('ControlOrMeta+d');
  await expect(canvas.getByText('Hello', { exact: true })).toHaveCount(2);
  await page
    .getByRole('button', { name: 'Save component', exact: true })
    .click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await expect(copies.nth(0).getByText('Hello', { exact: true })).toHaveCount(
    2,
  );
  await expect(copies.nth(1).getByText('World', { exact: true })).toHaveCount(
    2,
  );

  // Both stay after reloading.
  await page.reload();
  await expect(copies).toHaveCount(2);
  await expect(copies.nth(1).getByText('World', { exact: true })).toHaveCount(
    2,
  );
});
