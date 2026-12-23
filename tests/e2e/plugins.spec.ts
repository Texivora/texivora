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
  // The icons have to come with the text of both their licenses.
  const license = await lucide
    .getByRole('link', { name: 'ISC and MIT' })
    .getAttribute('href');
  const text = await (await page.request.get(license ?? '')).text();
  expect(text).toContain('Lucide Icons and Contributors');
  expect(text).toContain('Cole Bemis');
  await lucide.getByRole('button', { name: 'Install Lucide' }).click();
  await expect(lucide.getByText('Installed', { exact: true })).toBeVisible();

  // It is the project's, not only this screen's.
  await page.reload();
  await waitForHydration(page);
  const remove = lucide.getByRole('button', { name: 'Remove Lucide' });
  await remove.click();
  await expect(
    lucide.getByRole('button', { name: 'Install Lucide' }),
  ).toBeVisible();
});
