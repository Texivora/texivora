import { expect, test } from '@playwright/test';
import {
  createApplication,
  createWorkspace,
  signUp,
  waitForHydration,
} from './helpers';

test('appearance defaults to circular, updates every app icon, and syncs after a new login', async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const email = `appearance-${crypto.randomUUID()}@example.test`;
  await signUp(page, email, 'Appearance owner');
  const workspace = await createWorkspace(page, 'Appearance workspace');
  await createApplication(page, workspace, 'Appearance app');
  await expect(page.locator('[data-icon-shape]').first()).toHaveAttribute(
    'data-icon-shape',
    'circle',
  );
  await page.goto('/settings/appearance');
  await waitForHydration(page);
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(
    dialog.getByRole('radio', { name: 'Circular', exact: true }),
  ).toBeChecked();
  await dialog
    .getByRole('radio', { name: 'Rounded square', exact: true })
    .click();
  await expect(dialog.getByRole('status')).toHaveText('Appearance saved.');
  await expect(page.locator('[data-icon-shape]').first()).toHaveAttribute(
    'data-icon-shape',
    'rounded',
  );
  await expect(page.locator('[data-icon-shape]').first()).toHaveCSS(
    'border-radius',
    /25%/,
  );
  await page.reload();
  await waitForHydration(page);
  await expect(
    dialog.getByRole('radio', { name: 'Rounded square', exact: true }),
  ).toBeChecked();
  await dialog
    .getByRole('radio', { name: 'Rounded square', exact: true })
    .focus();
  // Radix moves focus asynchronously and selects while the arrow key is held.
  await page.keyboard.down('ArrowRight');

  try {
    await expect(
      dialog.getByRole('radio', { name: 'Square', exact: true }),
    ).toBeChecked();
  } finally {
    await page.keyboard.up('ArrowRight');
  }

  await expect(dialog.getByRole('status')).toHaveText('Appearance saved.');
  await page.goto('/settings/applications');
  await expect(dialog.locator('[data-icon-shape="square"]')).toHaveCount(1);
  await expect(dialog.locator('[data-icon-shape="square"]')).toHaveCSS(
    'border-radius',
    '0px',
  );
  const other = await browser.newContext();

  try {
    const response = await other.request.post(
      'http://localhost:3000/api/auth/sign-in/email',
      {
        headers: { origin: 'http://localhost:3000' },
        data: { email, password: 'Local-test-password-123!' },
      },
    );
    expect(response.status()).toBe(200);
    const device = await other.newPage();
    await device.setViewportSize({ width: 390, height: 844 });
    await device.goto('http://localhost:3000/settings');
    await waitForHydration(device);
    await device.getByRole('link', { name: 'Appearance', exact: true }).click();
    await expect(
      device.getByRole('heading', { name: 'Appearance', exact: true }),
    ).toBeVisible();
    await expect(
      device.getByRole('radio', { name: 'Square', exact: true }),
    ).toBeChecked();
    await device.getByRole('radio', { name: 'Circular', exact: true }).click();
    await expect(device.getByRole('status')).toHaveText('Appearance saved.');
    await device.reload();
    await waitForHydration(device);
    await expect(
      device.getByRole('radio', { name: 'Circular', exact: true }),
    ).toBeChecked();
    await device.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(device).toHaveURL(/\/settings$/);
    await page.reload();
    await expect(dialog.locator('[data-icon-shape="circle"]')).toHaveCount(1);
  } finally {
    await other.close();
  }
});
