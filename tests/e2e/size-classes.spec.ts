import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  pageWidth,
  placeElement,
} from './helpers';

test('the size class switcher previews the page at each class width', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `sizes-${crypto.randomUUID()}@example.test`,
    'Size owner',
  );
  const workspace = await createWorkspace(page, 'Size workspace');
  await createApplication(page, workspace, 'Size test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await placeElement(page, 'Text', 60, 60, 320, 80);
  await expect.poll(() => pageWidth(root)).toBe(1440);

  // A web app is designed for desktops; other classes are shown, not edited.
  await expect(
    sizes.getByRole('radio', { name: 'Desktop (designed for)' }),
  ).toHaveAttribute('aria-checked', 'true');
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect(page).toHaveURL(/size=compact/);
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(page.getByText('Showing the Phone layout.')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toBeDisabled();
  await sizes.getByRole('radio', { name: 'Tablet' }).click();
  await expect(page).toHaveURL(/size=medium/);
  await expect.poll(() => pageWidth(root)).toBe(834);

  await page.getByRole('link', { name: 'Edit in Desktop' }).click();
  await expect(page).not.toHaveURL(/size=/);
  await expect.poll(() => pageWidth(root)).toBe(1440);
  await expect(page.getByText(/^Showing the/)).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Text', exact: true }),
  ).toBeEnabled();

  // Narrow windows keep one button with a menu, so the header still fits.
  await page.setViewportSize({ width: 834, height: 1194 });
  await expect(sizes).toBeHidden();
  await page.getByRole('button', { name: 'Size class: Desktop' }).click();
  await page.getByRole('menuitemradio', { name: 'Phone' }).click();
  await expect(page).toHaveURL(/size=compact/);
  await expect.poll(() => pageWidth(root)).toBe(393);
  await expect(
    page.getByRole('button', { name: 'Size class: Phone' }),
  ).toBeVisible();
});
