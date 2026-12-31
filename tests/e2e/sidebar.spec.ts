import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  projectResource,
} from './helpers';

test('someone arranges the menu of a project and opens a link of it in a new tab', async ({
  page,
}) => {
  await createAccount(
    page,
    `sidebar-${crypto.randomUUID()}@example.test`,
    'Sidebar owner',
  );
  const workspace = await createWorkspace(page, 'Sidebar workspace');
  await createApplication(page, workspace, 'Sidebar app', 'website');
  const entries = page.getByRole('link', {
    name: /^(Assets|Activity|Files|Plugins|Theme)$/,
  });

  // Whatever else plugins put in the menu, these two are next to each other.
  const atTheEnd = page.getByText(/^Assets is at place (\d+) of \1\.$/);
  const oneUp = page.getByText(/^Assets is at place (\d+) of (?!\1\.)\d+\.$/);

  // Dragging an entry moves it, and does not follow its link.
  const assets = await projectResource(page, 'Assets');
  const theme = await projectResource(page, 'Theme');
  await theme.scrollIntoViewIfNeeded();
  await assets.hover();
  await page.mouse.down();
  await theme.hover();
  await theme.hover();
  await expect(atTheEnd).toBeAttached();
  await page.mouse.up();
  await expect(entries).toHaveText([
    'Activity',
    'Files',
    'Plugins',
    'Theme',
    'Assets',
  ]);
  await expect(page).not.toHaveURL(/\/assets$/);

  await page.reload();
  await projectResource(page, 'Assets');
  await expect(entries).toHaveText([
    'Activity',
    'Files',
    'Plugins',
    'Theme',
    'Assets',
  ]);

  // With the keyboard too, and a screen reader says how on the link itself.
  await assets.focus();
  await expect(assets).toHaveAccessibleDescription(/^Press the space bar/);
  await page.keyboard.press('Space');
  await expect(atTheEnd).toBeAttached();
  await expect(async () => {
    // One that comes right after it was picked up can get lost.
    await page.keyboard.press('ArrowUp');
    await expect(oneUp).toBeAttached({
      timeout: 1000,
    });
  }).toPass();
  await page.keyboard.press('Space');
  await expect(entries).toHaveText([
    'Activity',
    'Files',
    'Plugins',
    'Assets',
    'Theme',
  ]);

  // Opening one in a new tab leaves nothing over the page.
  await (await projectResource(page, 'SEO')).click({ button: 'middle' });
  await expect(page.getByRole('tab', { name: 'SEO' })).toBeVisible();
  await expect(
    page.getByRole('dialog', { name: 'Project resources' }),
  ).toHaveCount(0);
});
