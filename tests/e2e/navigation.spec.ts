import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  signUpWithForm,
  waitForHydration,
} from './helpers';

test('sidebar lists only the selected workspace applications and preserves the Studio shell', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `sidebar-${suffix}@example.test`,
    'Workspace owner',
  );
  const firstWorkspace = `First ${suffix}`;
  const firstWorkspaceUrl = await createWorkspace(page, firstWorkspace);
  const firstApp = `First application ${suffix}`;
  const firstAppUrl = await createApplication(
    page,
    firstWorkspaceUrl,
    firstApp,
  );
  const secondWorkspace = `Second ${suffix}`;
  const secondWorkspaceUrl = await createWorkspace(page, secondWorkspace);
  const secondApp = `Second application ${suffix}`;
  await createApplication(page, secondWorkspaceUrl, secondApp);
  const nav = page.getByRole('navigation', { name: 'Project navigation' });
  await expect(
    nav.getByRole('link', { name: secondApp, exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toHaveCount(0);
  await expect(
    nav.getByRole('link', { name: 'Projects', exact: true }),
  ).toHaveCount(0);
  await expect(
    nav.getByRole('link', { name: 'Workspaces', exact: true }),
  ).toHaveCount(0);
  const shell = await page
    .locator('[data-slot="sidebar"]')
    .first()
    .elementHandle();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await expect(
    page
      .getByRole('menuitem', { name: firstWorkspace, exact: true })
      .locator('[data-slot="application-count"]'),
  ).toHaveText('1');
  await expect(
    page
      .getByRole('menuitem', { name: secondWorkspace, exact: true })
      .locator('[data-slot="application-count"]'),
  ).toHaveText('1');
  await page
    .getByRole('menuitem', { name: firstWorkspace, exact: true })
    .click();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: secondApp, exact: true }),
  ).toHaveCount(0);
  expect(await shell?.evaluate((element) => element.isConnected)).toBe(true);
  await nav.getByRole('link', { name: firstApp, exact: true }).click();
  await expect(page).toHaveURL(firstAppUrl);
  await expect(
    nav.getByRole('link', { name: firstApp, exact: true }),
  ).toHaveAttribute('data-active', 'true');
  await page.reload();
  await waitForHydration(page);
  await expect(
    page.getByRole('button', { name: 'Switch workspace' }),
  ).toHaveAttribute('title', firstWorkspace);
  await page.goBack();
  await expect(page).toHaveURL(firstWorkspaceUrl);
  await waitForHydration(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page.getByRole('button', { name: 'Switch workspace' }).click();
  await page
    .getByRole('menuitem', { name: secondWorkspace, exact: true })
    .click();
  await expect(page).toHaveURL(secondWorkspaceUrl);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle Sidebar' }).click();
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: secondApp, exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('main', { name: 'Builder unavailable on mobile' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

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

test('cached navigation does not show loading states or wait for server requests @polish', async ({
  page,
}) => {
  test.setTimeout(60000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(
    page,
    `layout-cache-${suffix}@example.test`,
    'Cache owner',
  );
  const name = `Cached workspace ${suffix}`;
  await createWorkspace(page, name);
  await page.getByRole('link', { name: 'All projects', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true, level: 1 }),
  ).toBeVisible();
  let requests = 0;
  await page.route('**/*_serverFn*', async (route) => {
    requests += 1;
    await route.abort();
  });
  await page.evaluate(() => {
    const observed = { loading: false };
    Object.assign(window, { navigationLoading: observed });
    new MutationObserver(() => {
      if (document.querySelector('[role="status"][aria-label^="Loading"]')) {
        observed.loading = true;
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page
    .getByRole('button', { name: 'Switch workspace', exact: true })
    .click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  await expect(
    page.getByRole('heading', { name, level: 1, exact: true }),
  ).toBeVisible();
  expect(requests).toBe(0);
  expect(
    await page.evaluate(() => Reflect.get(window, 'navigationLoading').loading),
  ).toBe(false);
  await page.unroute('**/*_serverFn*');
});

test('dialogs become drawers on phones and keep their actions on screen @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  const suffix = crypto.randomUUID().slice(0, 8);
  await createAccount(page, `drawer-${suffix}@example.test`, 'Drawer owner');
  const workspaceUrl = await createWorkspace(page, `Drawers ${suffix}`);
  const applicationUrl = await createApplication(
    page,
    workspaceUrl,
    `Phone ${suffix}`,
  );
  await page.setViewportSize({ width: 390, height: 600 });

  for (const [path, action] of [
    [
      `${workspaceUrl}?panel=create-project&start=web-app-with-backend&creationStep=details`,
      'Create project',
    ],
    [
      applicationUrl
        .split('/apps/')[0]!
        .replace('/projects/', '/settings/applications/'),
      'Save project',
    ],
  ] as const) {
    await page.goto(path);
    await waitForHydration(page);
    const drawer = page.locator('[data-vaul-drawer]');
    await expect(drawer).toBeVisible();
    await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);
    await expect(
      drawer.getByRole('button', { name: action, exact: true }),
    ).toBeInViewport();
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(
    `${workspaceUrl}?panel=create-project&start=web-app-with-backend&creationStep=details`,
  );
  await waitForHydration(page);
  await expect(page.locator('[data-slot="dialog-content"]')).toBeVisible();
  await expect(page.locator('[data-vaul-drawer]')).toHaveCount(0);
});
