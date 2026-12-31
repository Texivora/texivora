import { expect, type Page, test } from '@playwright/test';
import { breakBranding, createAccount, waitForHydration } from './helpers';

async function openStudio(page: Page, address: string) {
  await createAccount(
    page,
    `notifications-${crypto.randomUUID()}@example.test`,
    'Notifications owner',
  );
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
}

test('the bell opens and closes the notifications', async ({ page }) => {
  await openStudio(page, '/projects');
  const bell = page.getByRole('button', { name: 'Notifications', exact: true });
  const list = page.getByRole('dialog', { name: 'Notifications', exact: true });

  await bell.click();
  await expect(list).toBeVisible();
  // One inside it leaves it open.
  await list.getByRole('button', { name: 'Filter notifications' }).click();
  const filters = page.getByRole('dialog', { name: 'Filter notifications' });
  await expect(filters).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(filters).toHaveCount(0);
  await expect(list).toBeVisible();

  await bell.click();
  await expect(list).toHaveCount(0);
  await bell.click();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(bell).toBeFocused();

  // What is pressed outside it keeps the focus.
  const tab = page.getByRole('tab', { name: 'Projects', exact: true });
  await bell.click();
  await tab.click();
  await expect(list).toHaveCount(0);
  await expect(tab).toBeFocused();
});

test('notices show without the plugin that draws them', async ({ page }) => {
  await openStudio(page, '/recovery');
  await page.getByRole('button', { name: 'Is something else broken?' }).click();
  await page
    .getByRole('button', { name: 'Turn off Notifications', exact: true })
    .click();

  await breakBranding(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  const notice = page.getByText('Branding was turned off');
  await expect(notice).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(notice).toHaveCount(0);
});
