import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('an owner installs an icon pack and removes it', async ({ page }) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `plugins-${crypto.randomUUID()}@example.test`,
    'Plugins owner',
  );
  const workspace = await createWorkspace(page, 'Plugins workspace');
  await createApplication(page, workspace, 'Plugins test');
  await showProjectTools(page);
  await page.getByRole('link', { name: 'Plugins', exact: true }).click();
  await expect(page).toHaveURL(/\/plugins$/);

  const lucide = page.getByRole('listitem', { name: 'Lucide', exact: true });
  const logos = page.getByRole('listitem', {
    name: 'Simple Icons',
    exact: true,
  });
  await page.getByLabel('Search plugins').fill('logos');
  await expect(lucide).toBeHidden();
  await expect(logos).toBeVisible();
  await page.getByLabel('Search plugins').fill('');
  await lucide.getByRole('link', { name: 'Lucide' }).click();
  await expect(
    page.getByRole('link', { name: 'Website', exact: true }),
  ).toHaveAttribute('href', 'https://lucide.dev');
  await expect(page).toHaveURL(/\/plugins\/[0-9a-f-]{36}/);

  const detail = page.getByRole('article', { name: 'Lucide' });
  // The icons have to come with the text of both their licenses.
  const license = await detail
    .getByRole('link', { name: 'ISC and MIT' })
    .getAttribute('href');
  const text = await (await page.request.get(license ?? '')).text();
  expect(text).toContain('Lucide Icons and Contributors');
  expect(text).toContain('Cole Bemis');
  await detail.getByRole('button', { name: 'Install Lucide' }).click();
  await expect(detail.getByText('Installed', { exact: true })).toBeVisible();
  // The others stay in reach beside it.
  await expect(logos).toBeVisible();

  // Going back brings back the search the plugin was opened from.
  const search = page.getByLabel('Search plugins');
  await search.fill('logos');
  await expect(page).toHaveURL(/q=logos/);
  await page.goBack();
  await expect(search).toHaveValue('');
  await page.goForward();
  await expect(search).toHaveValue('logos');
  await expect(detail).toBeVisible();

  // It is the project's, not only this screen's.
  await page.reload();
  await waitForHydration(page);
  await detail.getByRole('button', { name: 'Remove Lucide' }).click();
  await expect(
    detail.getByRole('button', { name: 'Install Lucide' }),
  ).toBeVisible();
});

test('an install goes on in the notifications once its screen is left', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `plugin-install-${crypto.randomUUID()}@example.test`,
    'Plugins owner',
  );
  const workspace = await createWorkspace(page, 'Plugin install workspace');
  await createApplication(page, workspace, 'Plugin install');
  await showProjectTools(page);
  await page.getByRole('link', { name: 'Plugins', exact: true }).click();
  const lucide = page.getByRole('listitem', { name: 'Lucide', exact: true });
  await expect(lucide).toBeVisible();

  // The install starts, but cannot finish before the screen is left.
  const { promise: left, resolve: leave } = Promise.withResolvers<void>();
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') {
      await left;
    }

    await route.continue();
  });
  await lucide.getByRole('button', { name: 'Install Lucide' }).click();
  await expect(
    lucide.getByRole('progressbar', { name: 'Installing Lucide' }),
  ).toBeVisible();

  // Opening it once its data is old does not lose the progress. The waits let
  // the data age, and let a wrong read of it come back.
  await page.waitForTimeout(1500);
  await lucide.getByRole('link', { name: 'Lucide' }).click();
  await page.waitForTimeout(1000);
  await expect(
    page
      .getByRole('article', { name: 'Lucide' })
      .getByRole('progressbar', { name: 'Installing Lucide' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Assets', exact: true }).click();
  await expect(page).toHaveURL(/\/assets$/);
  leave();

  const bell = page.getByRole('button', { name: /^Notifications/ });
  await bell.click();
  const notification = page.getByRole('listitem', { name: 'Lucide installed' });
  await expect(notification).toBeVisible({ timeout: 15000 });

  // Its own screen shows it, so the notification is done.
  await notification.getByRole('link', { name: /Open plugin/ }).click();
  await expect(
    page.getByRole('button', { name: 'Remove Lucide' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Assets', exact: true }).click();
  await expect(page).toHaveURL(/\/assets$/);
  await page.reload();
  await waitForHydration(page);
  await bell.click();
  await expect(page.getByText('No notifications yet.')).toBeVisible();
});
