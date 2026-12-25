import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  signUpWithForm,
  waitForHydration,
} from './helpers';

test('loader data is rendered on the server, hydrates once, and is cleared between accounts', async ({
  page,
}) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `loader-owner-${suffix}@example.test`,
    'Loader owner',
  );
  const name = `Private workspace ${suffix}`;
  const workspaceUrl = await createWorkspace(page, name);
  const applicationName = `Loader application ${suffix}`;
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    applicationName,
  );
  const applicationResponse = await page.request.get('/applications');
  expect(await applicationResponse.text()).toContain(`>${applicationName}<`);
  const htmlResponse = await page.request.get(workspaceUrl);
  expect(htmlResponse.status()).toBe(200);
  expect(await htmlResponse.text()).toContain(`>${name}<`);
  expect(htmlResponse.headers()['cache-control']).toContain('private');
  expect(htmlResponse.headers()['cache-control']).toContain('no-store');
  // The new project opened its own tab, whose label loads its data. Start
  // from the workspace alone so only its own loader data is checked.
  await page.evaluate(() => sessionStorage.removeItem('texivora-studio-tabs'));
  // Leave first, so a late request of the page before is not counted.
  await page.goto('about:blank');
  const hydrationRequests: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      new URL(request.url()).pathname.includes('_serverFn')
    ) {
      hydrationRequests.push(request.url());
    }
  });
  await page.goto(workspaceUrl);
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toBeVisible();
  expect(hydrationRequests).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signUpWithForm(
    page,
    `loader-other-${suffix}@example.test`,
    'Another account',
  );
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(page.getByRole('menuitem', { name, exact: true })).toHaveCount(
    0,
  );
  await page.keyboard.press('Escape');
  await page.goto(workspaceUrl);
  await waitForHydration(page);
  await expect(
    page.getByRole('heading', { name: 'Workspace unavailable' }),
  ).toBeVisible();
  await page.goto(applicationUrl);
  await waitForHydration(page);
  await expect(
    page.getByRole('heading', { name: 'Project unavailable' }),
  ).toBeVisible();
});
