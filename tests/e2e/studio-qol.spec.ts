import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  selectedNodeId,
  waitForHydration,
} from './helpers';

test('unsaved drafts survive a reload and are forgotten on sign-out', async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await createAccount(
    page,
    `session-${crypto.randomUUID()}@example.test`,
    'Session owner',
  );
  const workspace = await createWorkspace(page, 'Session workspace');
  await createApplication(page, workspace, 'Session app');
  const bar = page.getByRole('toolbar', { name: 'Project bar' });
  await expect(bar.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await placeElement(page, 'Rectangle', 40, 40, 200, 120);
  const id = await selectedNodeId(page);
  await page.reload();
  await waitForHydration(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await expect(canvas.locator(`[data-element-id="${id}"]`)).toBeVisible();
  expect(errors.filter((text) => /hydrat/i.test(text))).toEqual([]);
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.sessionStorage.getItem('texivora-studio-session'),
      ),
    )
    .toContain(id!);
  // Leave the project with its draft still unsaved, as in another tab.
  await page.goto('/projects');
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  // Storage is cleared just after the sign-in page opens.
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.sessionStorage.getItem('texivora-studio-session'),
      ),
    )
    .toBeNull();
});
