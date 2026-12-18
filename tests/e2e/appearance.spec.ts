import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  waitForHydration,
} from './helpers';

test('appearance defaults to circular, updates every app icon, and syncs after a new login @polish', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(90000);
  const email = `appearance-${crypto.randomUUID()}@example.test`;
  await createAccount(page, email, 'Appearance owner');
  const workspace = await createWorkspace(page, 'Appearance workspace');
  await createApplication(page, workspace, 'Appearance app');
  await expect(page.locator('[data-icon-shape]').first()).toHaveAttribute(
    'data-icon-shape',
    'circle',
  );
  await page.goto('/settings/appearance');
  await waitForHydration(page);
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  // Project icons, Saving, Canvas and Tabs.
  await expect(dialog.locator('[data-slot=settings-section]')).toHaveCount(4);
  await expect(dialog.locator('[data-slot=settings-group]')).toHaveCount(4);
  await expect(dialog.locator('[data-slot=settings-row]')).toHaveCount(4);
  await dialog.screenshot({
    path: testInfo.outputPath('appearance-settings.png'),
  });
  await expect(
    dialog.getByRole('combobox', { name: 'Icon shape' }),
  ).toContainText('Circular');
  await dialog.getByRole('combobox', { name: 'Icon shape' }).click();
  await page
    .getByRole('option', { name: 'Rounded square', exact: true })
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
    dialog.getByRole('combobox', { name: 'Icon shape' }),
  ).toContainText('Rounded square');
  await dialog.getByRole('combobox', { name: 'Icon shape' }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('option', { name: 'Rounded square', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    page.getByRole('option', { name: 'Square', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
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
      `${studioOrigin}/api/auth/sign-in/email`,
      {
        headers: { origin: studioOrigin },
        data: { email, password: 'Local-test-password-123!' },
      },
    );
    expect(response.status()).toBe(200);
    const device = await other.newPage();
    await device.setViewportSize({ width: 390, height: 844 });
    await device.goto(`${studioOrigin}/settings`);
    await waitForHydration(device);
    await device.getByRole('link', { name: 'Appearance', exact: true }).click();
    await expect(
      device.getByRole('heading', { name: 'Appearance', exact: true }),
    ).toBeVisible();
    await expect(
      device.getByRole('combobox', { name: 'Icon shape' }),
    ).toContainText('Square');
    await device.getByRole('combobox', { name: 'Icon shape' }).click();
    await device.getByRole('option', { name: 'Circular', exact: true }).click();
    await expect(device.getByRole('status')).toHaveText('Appearance saved.');
    await device.reload();
    await waitForHydration(device);
    await expect(
      device.getByRole('combobox', { name: 'Icon shape' }),
    ).toContainText('Circular');
    await device.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(device).toHaveURL(/\/settings$/);
    await page.reload();
    await expect(dialog.locator('[data-icon-shape="circle"]')).toHaveCount(1);
  } finally {
    await other.close();
  }
});
