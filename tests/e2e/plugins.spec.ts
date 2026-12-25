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
