import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  placeElement,
  selectedNodeId,
  showProjectTools,
  waitForHydration,
} from './helpers';

async function addPage(page: Page, name: string) {
  await showProjectTools(page);
  await page.getByRole('button', { name: 'Add page', exact: true }).click();
  await page.getByLabel('New page name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'New page', exact: true }),
  ).toHaveCount(0);
}

test('fit and wheel zoom, hover navigation, native keycaps and multi-selection actions @polish', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `workspace-canvas-${crypto.randomUUID()}@example.test`,
    'Canvas owner',
  );
  const workspace = await createWorkspace(page, 'Canvas workspace');
  await createApplication(page, workspace, 'Canvas tools');
  await freePage(page);
  // The project sidebar shows until it is toggled, on the canvas too.
  await expect(
    page.getByRole('complementary', { name: 'Project tools', exact: true }),
  ).toBeVisible();
  const viewport = page.getByRole('region', {
    name: 'Left canvas',
    exact: true,
  });
  const canvas = page.getByLabel('Page canvas', { exact: true });
  // The canvas slides over while the project sidebar opens, so let it settle.
  await expect
    .poll(async () => {
      const frame = await viewport.boundingBox();
      const board = await canvas
        .locator('[data-element-id="root"]')
        .boundingBox();

      return Math.abs(
        board!.x + board!.width / 2 - frame!.x - frame!.width / 2,
      );
    })
    .toBeLessThan(3);
  const frame = await viewport.boundingBox();
  const board = await canvas.locator('[data-element-id="root"]').boundingBox();
  expect(board!.width).toBeLessThan(frame!.width);
  expect(board!.height).toBeLessThan(frame!.height);
  const before = Number(await viewport.getAttribute('data-zoom'));
  await page.mouse.move(frame!.x + frame!.width / 2, frame!.y + 80);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => Number(await viewport.getAttribute('data-zoom')))
    .toBeGreaterThan(before);
  await page
    .getByRole('button', { name: 'Collapse inspector', exact: true })
    .click();
  const mini = await page
    .getByRole('complementary', { name: 'Quick inspector' })
    .boundingBox();
  const zoom = await page
    .getByRole('combobox', { name: 'Canvas zoom' })
    .boundingBox();
  expect(mini!.y).toBeGreaterThan(zoom!.y + zoom!.height);
  await page
    .getByRole('button', { name: 'Expand inspector', exact: true })
    .click();
  await page.getByRole('link', { name: 'Canvas tools', exact: true }).hover();
  // The open project's sidebar is showing, so the rail does not preview it.
  await expect(
    page.getByRole('complementary', { name: 'Project preview navigation' }),
  ).toHaveCount(0);
  await page.keyboard.press('Control+b');
  await page.mouse.move(800, 120);
  await page.getByRole('link', { name: 'Canvas tools', exact: true }).hover();
  await expect(
    page.getByRole('complementary', { name: 'Project preview navigation' }),
  ).toBeVisible();
  await page.mouse.move(800, 120);
  await expect(
    page.getByRole('complementary', { name: 'Project preview navigation' }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Preview page', exact: true }).hover();
  await expect(
    page.getByRole('tooltip').locator('[data-slot="kbd"]'),
  ).toHaveCount(2);
  await placeElement(page, 'Rectangle', 50, 50, 180, 100);
  await placeElement(page, 'Circle', 400, 80, 80, 80);
  const shape = canvas
    .locator(
      '[data-element-type="rectangle"][data-element-id]:not([data-element-id="root"])',
    )
    .first();
  await shape.click({ position: { x: 10, y: 10 }, modifiers: ['Shift'] });
  await expect(canvas.locator('[data-selected="true"]')).toHaveCount(2);
  const beforeGroup = await shape.boundingBox();
  const beforeCircle = await canvas
    .locator('[data-element-type="circle"]')
    .boundingBox();
  await page.mouse.move(beforeGroup!.x + 12, beforeGroup!.y + 12);
  await page.mouse.down();
  await page.mouse.move(beforeGroup!.x + 42, beforeGroup!.y + 32, { steps: 5 });
  await page.mouse.up();
  await expect(canvas.locator('[data-selected="true"]')).toHaveCount(2);
  const afterCircle = await canvas
    .locator('[data-element-type="circle"]')
    .boundingBox();
  expect(afterCircle!.x - beforeCircle!.x).toBeCloseTo(30, 0);
  expect(afterCircle!.y - beforeCircle!.y).toBeCloseTo(20, 0);

  await shape.click({ button: 'right', position: { x: 12, y: 12 } });
  await page.getByRole('menuitem', { name: /Duplicate selection/ }).click();
  await expect(canvas.locator('[data-element-id]')).toHaveCount(5);
  await canvas
    .locator('[data-selected="true"]')
    .first()
    .click({ button: 'right', position: { x: 10, y: 10 } });
  await page.getByRole('menuitem', { name: /Delete selection/ }).click();
  await expect(canvas.locator('[data-element-id]')).toHaveCount(3);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.locator('[data-element-id]')).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('fitted-workspace.png') });
});

/** Clicks the page background of the split pane showing a page that is not being edited. */
async function focusSplitPage(page: Page, name: string) {
  await page
    .getByLabel(`Preview ${name}`, { exact: true })
    .locator('[data-element-id="root"]')
    .click({ position: { x: 5, y: 5 } });
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(name);
}

function splitView(page: Page) {
  return page.getByRole('group', { name: 'Split view', exact: true });
}

/** Zooms a split pane's canvas in with Ctrl and the wheel. */
async function zoomIn(page: Page, canvas: Locator) {
  const box = await canvas.boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + 80);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
}

test('split view opens pages beside each other, moves focus between panes and keeps drafts @polish', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `split-${crypto.randomUUID()}@example.test`,
    'Split owner',
  );
  const workspace = await createWorkspace(page, 'Split workspace');
  await createApplication(page, workspace, 'Split project');
  // A single page can be compared with itself in split view.
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  await expect(splitView(page)).toBeVisible();
  await expect(page.getByLabel('Preview Home', { exact: true })).toBeVisible();
  // The two copies zoom apart, and one click focuses the other copy.
  const leftCopy = page.getByRole('region', {
    name: 'Left canvas',
    exact: true,
  });
  const rightCopy = page.getByRole('region', {
    name: 'Right canvas',
    exact: true,
  });
  const leftZoom = await leftCopy.getAttribute('data-zoom');
  const rightZoom = Number(await rightCopy.getAttribute('data-zoom'));
  await zoomIn(page, rightCopy);
  await expect
    .poll(async () => Number(await rightCopy.getAttribute('data-zoom')))
    .toBeGreaterThan(rightZoom);
  await expect(leftCopy).toHaveAttribute('data-zoom', leftZoom!);
  const zoomed = await rightCopy.getAttribute('data-zoom');
  await page
    .getByLabel('Preview Home', { exact: true })
    .locator('[data-element-id="root"]')
    .click({ position: { x: 5, y: 5 } });
  await expect(
    page.getByRole('region', { name: 'Right pane', exact: true }),
  ).toHaveAttribute('data-focused', '');
  await expect(rightCopy).toHaveAttribute('data-zoom', zoomed!);
  await page
    .getByRole('button', { name: 'Close Home pane', exact: true })
    .last()
    .click();
  await expect(splitView(page)).toHaveCount(0);

  // A sole other page opens beside this one.
  await addPage(page, 'About');
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  await expect(page.getByLabel('Preview Home', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About',
  );
  await page
    .getByRole('button', { name: 'Close Home pane', exact: true })
    .click();

  // With more pages, the new pane offers a choice.
  await addPage(page, 'Contact');
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  const chooser = page.getByRole('region', { name: 'Choose a split pane' });
  await expect(chooser).toBeVisible();
  // Closing the page beside an empty pane ends the split on the page.
  await page
    .getByRole('button', { name: 'Close Contact pane', exact: true })
    .click();
  await expect(splitView(page)).toHaveCount(0);
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Contact',
  );
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  await expect(chooser).toBeVisible();
  await chooser
    .getByRole('button', { name: 'Open Home in split view', exact: true })
    .click();
  await showProjectTools(page);
  const left = page.getByRole('region', { name: 'Left canvas', exact: true });
  const right = page.getByRole('region', { name: 'Right canvas', exact: true });
  const leftPane = page.getByRole('region', { name: 'Left pane', exact: true });
  const rightPane = page.getByRole('region', {
    name: 'Right pane',
    exact: true,
  });
  const a = await leftPane.boundingBox();
  const b = await rightPane.boundingBox();
  expect(Math.abs(a!.width - b!.width)).toBeLessThan(4);
  expect(b!.x).toBeGreaterThanOrEqual(a!.x + a!.width);

  // Each pane keeps its own zoom.
  const oldLeft = await left.getAttribute('data-zoom');
  const oldRight = Number(await right.getAttribute('data-zoom'));
  const rightCanvas = await right.boundingBox();
  await page.mouse.move(
    rightCanvas!.x + rightCanvas!.width / 2,
    rightCanvas!.y + 80,
  );
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => Number(await right.getAttribute('data-zoom')))
    .toBeGreaterThan(oldRight);
  await expect(left).toHaveAttribute('data-zoom', oldLeft!);

  // One click focuses the other pane, and the panes keep their places.
  await focusSplitPage(page, 'Home');
  await expect(leftPane).toContainText('Contact');
  await expect(
    page.getByLabel('Preview Contact', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('complementary', { name: 'Project tools' }),
  ).toBeVisible();

  // Drafts belong to pages, so they follow focus between panes.
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Draft in right pane');
  const selectedNode = await selectedNodeId(page);
  await focusSplitPage(page, 'Contact');
  await focusSplitPage(page, 'Home');
  await expect(page.getByLabel('Text content')).toHaveValue(
    'Draft in right pane',
  );
  expect(await selectedNodeId(page)).toBe(selectedNode);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // Another layout resizes the panes.
  await page.getByRole('button', { name: 'Split layout', exact: true }).click();
  await page
    .getByRole('menuitemradio', { name: 'Two thirds left', exact: true })
    .click();
  await expect
    .poll(async () => {
      const wide = await leftPane.boundingBox();
      const narrow = await rightPane.boundingBox();

      return wide!.width / narrow!.width;
    })
    .toBeGreaterThan(1.6);

  // The split survives a reload.
  await page.reload();
  await waitForHydration(page);
  await expect(splitView(page)).toBeVisible();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await expect(
    page.getByLabel('Preview Contact', { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('split-panes.png') });

  // Links from before split view moved to the project still open a split.
  const url = new URL(page.url());
  const contactPath = url.pathname;
  url.search = '';
  await page.goto(
    `${url.pathname}?canvas=split&pages=${encodeURIComponent(
      JSON.stringify([contactPath.split('/').at(-1)]),
    )}`,
  );
  await waitForHydration(page);
  await expect(splitView(page)).toBeVisible();
  await expect(page).not.toHaveURL(/canvas=split/);
});

test('split view puts a Web app page beside a Mobile app page and its releases', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `split-apps-${crypto.randomUUID()}@example.test`,
    'Split apps owner',
  );
  const workspace = await createWorkspace(page, 'Split apps workspace');
  await createApplication(page, workspace, 'Split apps', 'website');
  await showProjectTools(page);
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });
  await tools.getByRole('link', { name: 'Add to project' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add to project' });
  await dialog.getByRole('radio', { name: 'Mobile app', exact: true }).click();
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(dialog).toHaveCount(0);

  // The Web app's row opens its first page beside the Mobile app page.
  await tools
    .getByRole('button', { name: 'Web app actions', exact: true })
    .click();
  await page
    .getByRole('menuitem', { name: 'Open in split view', exact: true })
    .click();
  const right = page.getByRole('region', { name: 'Right pane', exact: true });
  await expect(splitView(page)).toBeVisible();
  await expect(right).toContainText('Page in Web app');
  await expect(
    page.getByRole('region', { name: 'Left pane', exact: true }),
  ).toContainText('Page in Mobile app');

  // Focusing the Web app page shows its Releases in the sidebar.
  await right.getByRole('button', { name: 'Focus Home', exact: true }).click();
  await expect(
    tools
      .getByRole('navigation', { name: 'Parts' })
      .getByRole('link', { name: 'Home', exact: true })
      .and(tools.locator('[aria-current=page]')),
  ).toHaveAttribute(
    'href',
    `${new URL(page.url()).pathname}${new URL(page.url()).search}`,
  );

  // Open in split view replaces the pane that is not being edited.
  await tools
    .getByRole('link', { name: 'Releases', exact: true })
    .click({ button: 'right' });
  const releases = page.getByRole('menuitem', {
    name: 'Open in split view',
    exact: true,
  });
  await expect(releases).toHaveAttribute('href', /layout=/);
  await releases.click();
  const left = page.getByRole('region', { name: 'Left pane', exact: true });
  await expect(left).toContainText('No releases yet');
  await expect(right).toContainText('Page in Web app');

  // Focusing the releases pane makes it the route; the page stays beside it.
  await left
    .getByRole('button', { name: 'Focus Releases', exact: true })
    .click();
  await expect(page).toHaveURL(/\/releases/);
  await expect(right).toContainText('Page in Web app');
  await page.reload();
  await waitForHydration(page);
  await expect(splitView(page)).toBeVisible();
  await expect(left).toContainText('No releases yet');
});

test('global Studio tabs preserve drafts and confirm closing dirty projects', async ({
  page,
}, testInfo) => {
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
  await expect(
    page.getByRole('tab').filter({ hasText: 'Project Beta' }),
  ).toHaveCount(0);
  // With Beta's Home closed, the remaining Home tab no longer names its project.
  await page.getByRole('tab', { name: /^Home/ }).click();
  await expect(page.getByLabel('Text content')).toHaveValue('Alpha draft');
  await page.screenshot({ path: testInfo.outputPath('studio-tabs.png') });
});

test('tabs per resource share page drafts and survive a reload', async ({
  page,
}, testInfo) => {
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
  await page.screenshot({ path: testInfo.outputPath('resource-tabs.png') });
});

test('links open in a new tab when the account, workspace or project says so', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `link-target-${crypto.randomUUID()}@example.test`,
    'Link target owner',
  );
  const workspace = await createWorkspace(page, 'Link target workspace');
  await createApplication(page, workspace, 'Linked site');
  const home = page.url();
  const projectId = new URL(home).pathname.split('/')[2];
  const tablist = page.getByRole('tablist', { name: 'Studio tabs' });
  const tools = page.getByRole('complementary', {
    name: 'Project tools',
    exact: true,
  });

  const allTabs = tablist.getByRole('tab');
  const homeTab = allTabs.filter({ hasText: 'Home' });

  /**
   * Chooses where links open in a settings page, then reloads Home. Studio
   * restores the tabs it had, and Home's tab shows the page again.
   */
  async function chooseLinkTarget(settings: string, option: string) {
    const open = await allTabs.count();
    const selectedTab = await tablist
      .getByRole('tab', { selected: true })
      .evaluate((tab) => tab.id);
    const addresses = await allTabs.evaluateAll((tabs) =>
      tabs.map((tab) => tab.getAttribute('href')),
    );
    await page.goto(settings);
    await waitForHydration(page);
    const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() =>
        page
          .getByRole('tablist', { name: 'Studio tabs', includeHidden: true })
          .getByRole('tab', { includeHidden: true })
          .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('href'))),
      )
      .toEqual(addresses);
    await expect(
      page
        .getByRole('tablist', { name: 'Studio tabs', includeHidden: true })
        .getByRole('tab', { selected: true, includeHidden: true }),
    ).toHaveAttribute('id', selectedTab);
    await dialog.getByRole('combobox', { name: 'Open links in' }).click();
    await page.getByRole('option', { name: option, exact: true }).click();
    await expect(
      dialog.getByRole('combobox', { name: 'Open links in' }),
    ).toContainText(option);
    await page.goto(home);
    await waitForHydration(page);
    await expect(allTabs).toHaveCount(open);
    await expect(homeTab).toHaveAttribute('aria-selected', 'true');
    await showProjectTools(page);
  }

  // By default a link opens in the current tab.
  await showProjectTools(page);
  const start = await allTabs.count();
  await tools.getByRole('link', { name: 'Theme', exact: true }).click();
  await expect(page).toHaveURL(/\/theme$/);
  await expect(allTabs).toHaveCount(start);
  await page.goBack();
  await expect(homeTab).toHaveAttribute('aria-selected', 'true');

  // With the account's default set to New tab, a link opens a tab after
  // the current one, which keeps its page.
  await chooseLinkTarget('/settings/appearance', 'New tab');
  await tools.getByRole('link', { name: 'Releases', exact: true }).click();
  const releasesTab = tablist.getByRole('tab', { name: /^Releases/ });
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(allTabs).toHaveCount(start + 1);
  await expect(homeTab).toHaveCount(1);
  // Something already open still goes to its tab.
  await homeTab.click();
  await tools.getByRole('link', { name: 'Releases', exact: true }).click();
  await expect(releasesTab).toHaveAttribute('aria-selected', 'true');
  await expect(allTabs).toHaveCount(start + 1);
  // Search Studio follows the setting too.
  await homeTab.click();
  await page.keyboard.press('Control+k');
  const search = page.getByRole('dialog', {
    name: 'Search Studio',
    exact: true,
  });
  await search
    .getByRole('combobox', { name: 'Search Studio' })
    .fill('All projects');
  await search
    .getByRole('option', { name: 'All projects', exact: true })
    .click();
  const projectsTab = tablist.getByRole('tab', {
    name: 'Projects',
    exact: true,
  });
  await expect(projectsTab).toHaveAttribute('aria-selected', 'true');
  await expect(allTabs).toHaveCount(start + 2);
  await expect(homeTab).toHaveCount(1);

  // The project can choose the current tab over the account's default.
  await chooseLinkTarget(`/settings/applications/${projectId}`, 'Current tab');
  await tools.getByRole('link', { name: 'Theme', exact: true }).click();
  await expect(page).toHaveURL(/\/theme$/);
  // Home's tab now shows Theme, rather than a new tab beside it.
  await expect(homeTab).toHaveCount(0);
  await expect(allTabs).toHaveCount(start + 2);

  // A workspace's choice reaches links to its projects as soon as it is
  // saved, without a reload.
  await chooseLinkTarget(
    `/settings/applications/${projectId}`,
    'Workspace default',
  );
  await page.goto(`${home}?settings=workspaces/${workspace.split('/').at(-1)}`);
  await waitForHydration(page);
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await settings.getByRole('combobox', { name: 'Open links in' }).click();
  await page.getByRole('option', { name: 'Current tab', exact: true }).click();
  await expect(
    settings.getByRole('combobox', { name: 'Open links in' }),
  ).toContainText('Current tab');
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await showProjectTools(page);
  const before = await allTabs.count();
  await tools.getByRole('link', { name: 'Theme', exact: true }).click();
  await expect(
    tablist.getByRole('tab', { name: 'Theme', exact: true, selected: true }),
  ).toBeVisible();
  await expect(allTabs).toHaveCount(before);
});
