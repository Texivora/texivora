import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  showProjectTools,
  waitForHydration,
} from './helpers';

test('global Studio tabs preserve drafts and confirm closing dirty projects', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `tabs-${crypto.randomUUID()}@example.test`,
    'Tabs owner',
  );
  const workspace = await createWorkspace(page, 'Tabs workspace');
  await createApplication(page, workspace, 'Project Alpha');
  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  const creation = page.getByRole('dialog');
  await creation
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await creation
    .getByRole('button', { name: 'Tabs workspace', exact: true })
    .click();
  await creation.getByLabel('Project name').fill('Project Beta');
  await creation
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(
    page.getByRole('tab').filter({ hasText: 'Project Beta' }),
  ).toBeVisible();
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Beta draft');
  await page.getByRole('tab').filter({ hasText: 'Project Alpha' }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Alpha draft');
  await page
    .getByRole('button', { name: 'New Studio tab', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Search Studio' }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Search Studio' })
    .fill('Manage workspaces');
  await page
    .getByRole('option', { name: 'Manage workspaces', exact: true })
    .click();
  await expect(
    page.getByRole('tablist', { name: 'Studio tabs' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        !window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ),
  ).toBe(true);
  await page.getByRole('tab').filter({ hasText: 'Project Beta' }).click();
  await expect(page.getByLabel('Text content')).toHaveValue('Beta draft');
  await page
    .getByRole('button', { name: 'Close Home · Project Beta tab', exact: true })
    .click();
  await expect(page.getByRole('alertdialog')).toContainText(
    'Discard unsaved changes',
  );
  await page.getByRole('button', { name: 'Keep tab', exact: true }).click();
  await page
    .getByRole('button', { name: 'Close Home · Project Beta tab', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Discard and close', exact: true })
    .click();
  // The closing dialog hides the tabs from roles, so look for hidden ones too.
  await expect(
    page
      .getByRole('tab', { includeHidden: true })
      .filter({ hasText: 'Project Beta' }),
  ).toHaveCount(0);
  // With Beta's Home closed, the remaining Home tab no longer names its project.
  await page.getByRole('tab', { name: /^Home/ }).click();
  await expect(page.getByLabel('Text content')).toHaveValue('Alpha draft');
});

test('tabs per resource share page drafts and survive a reload', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `resource-tabs-${crypto.randomUUID()}@example.test`,
    'Resource tabs owner',
  );
  const workspace = await createWorkspace(page, 'Resource tabs workspace');
  await createApplication(page, workspace, 'Tabbed site');
  const tablist = page.getByRole('tablist', { name: 'Studio tabs' });
  const homeTabs = tablist.getByRole('tab').filter({ hasText: 'Home' });
  // A unique name leaves the project out.
  await expect(
    tablist.getByRole('tab', { name: 'Home', exact: true }),
  ).toHaveCount(1);

  // Ctrl-click on a page that a tab already shows selects that tab rather
  // than opening another.
  await showProjectTools(page);
  const homeLink = page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('link', { name: 'Home', exact: true });
  await homeLink.click({ modifiers: ['ControlOrMeta'] });
  await expect(homeTabs).toHaveCount(1);
  await expect(homeTabs).toHaveAttribute('aria-selected', 'true');

  // The row menu opens Releases in a tab of its own.
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Releases', exact: true })
    .click({ button: 'right' });
  const openReleases = page.getByRole('menuitem', {
    name: 'Open in new tab',
    exact: true,
  });
  // It stays a real link, so the browser can copy or open it too.
  await expect(openReleases).toHaveAttribute('href', /\/releases$/);
  await openReleases.click();
  // Names are unique, so the project is left out of this tab's name.
  const releasesTab = tablist.getByRole('tab', { name: /^Releases/ });
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(homeTabs).toHaveCount(1);

  // Opening Releases again from Home selects its tab.
  await homeTabs.click();
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Releases', exact: true })
    .click({ button: 'right' });
  await openReleases.click();
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(releasesTab).toHaveCount(1);

  // Back returns to the tab the entry belongs to and leaves Releases open.
  await page.goBack();
  await expect(homeTabs).toHaveAttribute('aria-selected', 'true');
  await expect(releasesTab).toHaveCount(1);
  await expect(homeTabs).toHaveCount(1);
  // Forward shows Releases in its own tab again.
  await page.goForward();
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(homeTabs).toHaveCount(1);

  // Resting on a tab previews what it shows, like Chrome.
  await releasesTab.hover();
  const preview = page.getByLabel('Releases preview', { exact: true });
  await expect(preview).toBeVisible({ timeout: 4000 });
  await expect(preview).toContainText('Releases of');
  await expect(preview).toContainText('Tabbed site');
  // The project row shows the project's own icon.
  await expect(
    preview.locator('[data-slot="tab-preview-project"]'),
  ).toContainText('Tabbed site');
  await expect(
    preview.locator('[data-slot="tab-preview-project"] > :first-child'),
  ).toBeVisible();
  await page.mouse.move(0, 400);
  await expect(preview).toHaveCount(0);

  // A draft on Home stays while another tab is shown. Following a link to
  // Releases from Home shows the Releases tab without asking, and Home
  // keeps its page.
  await homeTabs.click();
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Shared draft');
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Releases', exact: true })
    .click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(releasesTab).toHaveCount(1);
  await expect(homeTabs).toHaveCount(1);
  await homeTabs.click();
  await expect(page.getByLabel('Text content')).toHaveValue('Shared draft');

  // Releases still shows the project, so closing Home keeps the draft
  // without asking.
  await page
    .getByRole('button', { name: 'Close Home tab', exact: true })
    .click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(homeTabs).toHaveCount(0);
  await releasesTab.click();
  await showProjectTools(page);
  await homeLink.click({ modifiers: ['ControlOrMeta'] });
  await expect(homeTabs).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Text content')).toHaveValue('Shared draft');

  // Tabs come back after a reload, in the same order.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  const allTabs = tablist.getByRole('tab');
  await expect(allTabs).toHaveCount(3);
  await expect(allTabs.nth(1)).toContainText('Releases');
  await expect(allTabs.nth(2)).toContainText('Home');
  await expect(allTabs.nth(2)).toHaveAttribute('aria-selected', 'true');
});
