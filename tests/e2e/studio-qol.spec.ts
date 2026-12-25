import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  selectedNodeId,
  showProjectTools,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

async function command(page: Page, name: string) {
  await pressKeybinding(page, studioKeys.search);
  const dialog = page.getByRole('dialog', {
    name: 'Search Studio',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Search Studio' }).fill(name);
  await dialog.getByRole('option', { name, exact: true }).click();
}

async function newPage(page: Page, name: string) {
  await showProjectTools(page);
  await page.getByRole('button', { name: 'Add page', exact: true }).click();
  await page.getByLabel('New page name').fill(name);
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(name);
}

test('empty tabs, middle close and global creation commands share one Studio header @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `start-${crypto.randomUUID()}@example.test`,
    'Studio starter',
  );
  await page
    .getByRole('tab', { name: 'Projects', exact: true })
    .click({ button: 'middle' });
  await expect(
    page.getByRole('heading', { name: 'Texivora Studio', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.locator('main header')).toHaveCount(0);
  await pressKeybinding(page, studioKeys.settings);
  await expect(
    page.getByRole('dialog', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Texivora Studio', exact: true }),
  ).toBeVisible();
  await command(page, 'New workspace');
  await page.getByLabel('Workspace name').fill('Command workspace');
  await page
    .getByRole('button', { name: 'Save workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Command workspace', exact: true }),
  ).toBeVisible();
  // With Workspaces open in a tab, New workspace from the new tab button
  // opens the editor in that tab rather than only selecting it.
  await page
    .getByRole('link', { name: 'Manage workspaces', exact: true })
    .click();
  const workspacesTab = page.getByRole('tab', {
    name: 'Workspaces',
    exact: true,
  });
  await expect(workspacesTab).toHaveCount(1);
  await page.getByRole('button', { name: 'New Studio tab' }).click();
  await page
    .getByRole('dialog', { name: 'Search Studio', exact: true })
    .getByRole('option', { name: 'New workspace', exact: true })
    .click();
  await expect(page.getByLabel('Workspace name')).toHaveValue('');
  // The editor is modal, so the tabs are checked once it closes.
  await page.keyboard.press('Escape');
  await expect(workspacesTab).toHaveCount(1);
  await expect(workspacesTab).toHaveAttribute('aria-selected', 'true');
  await command(page, 'New project');
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await dialog
    .getByRole('button', { name: 'Command workspace', exact: true })
    .click();
  await dialog.getByLabel('Project name').fill('Command project');
  await dialog
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(
    page.getByRole('form', { name: 'Page editor', exact: true }),
  ).toBeVisible();
  const header = page.locator('main [data-slot=page-header]');
  await expect(page.locator('main header')).toHaveCount(1);
  await header
    .getByRole('tablist')
    .click({ button: 'right', position: { x: 10, y: 10 } });
  await page
    .getByRole('menuitem', { name: 'Close all tabs', exact: true })
    .click();
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Recent', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('region', { name: 'Recent', exact: true })
    .getByRole('link', { name: /Command project/ })
    .click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
});

test('project shortcuts, page commands, contextual settings and direct profile switches @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `commands-${crypto.randomUUID()}@example.test`,
    'Command owner',
  );
  const workspace = await createWorkspace(page, 'Shortcut workspace');
  await createApplication(page, workspace, 'Shortcut project');
  await command(page, 'New page in Shortcut project');
  await page.getByLabel('New page name').fill('Contact');
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Contact',
  );
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Home', exact: true }).click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  await pressKeybinding(page, studioKeys.sidebar);
  await expect(
    page.getByRole('complementary', { name: 'Project tools', exact: true }),
  ).toHaveCount(0);
  await pressKeybinding(page, studioKeys.sidebar);
  await expect(
    page.getByRole('complementary', { name: 'Project tools', exact: true }),
  ).toBeVisible();
  await placeElement(page, 'Text');
  await page.getByLabel('Text content').fill('Saved by shortcut');
  await pressKeybinding(page, studioKeys.save);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await pressKeybinding(page, studioKeys.share);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  const viewport = page.getByRole('region', {
    name: 'Left canvas',
    exact: true,
  });
  const before = Number(await viewport.getAttribute('data-zoom'));
  await pressKeybinding(page, studioKeys.zoomIn);
  await expect
    .poll(async () => Number(await viewport.getAttribute('data-zoom')))
    .toBeGreaterThan(before);
  await pressKeybinding(page, studioKeys.zoomOut);
  await expect
    .poll(async () =>
      Math.abs(Number(await viewport.getAttribute('data-zoom')) - before),
    )
    .toBeLessThan(0.001);
  await pressKeybinding(page, studioKeys.settings);
  const settings = page.getByRole('dialog', { name: 'Settings', exact: true });
  await expect(settings.getByLabel('Project name')).toHaveValue(
    'Shortcut project',
  );
  await settings
    .getByRole('link', { name: 'Keyboard shortcuts', exact: true })
    .click();
  await expect(settings.getByText('Save page', { exact: true })).toBeVisible();
  await expect(
    settings.getByText('Share project', { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(
    page
      .getByLabel('Page canvas', { exact: true })
      .getByText('Saved by shortcut'),
  ).toBeVisible();
});

test('canvas bounds constrain dragging and Overview keeps page positions when focus changes @polish', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `boards-${crypto.randomUUID()}@example.test`,
    'Board owner',
  );
  const workspace = await createWorkspace(page, 'Board workspace');
  await createApplication(page, workspace, 'Board project');
  await placeElement(page, 'Rectangle', 70, 80, 150, 80);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = await canvas.locator('[data-element-id="root"]').boundingBox();
  const shape = canvas.locator(
    '[data-element-type="rectangle"]:not([data-element-id="root"])',
  );
  const bounds = await shape.boundingBox();
  await page.mouse.move(bounds!.x + 10, bounds!.y + 10);
  await page.mouse.down();
  await page.mouse.move(root!.x - 15, root!.y - 15, { steps: 6 });
  await page.mouse.up();
  const moved = await shape.boundingBox();
  expect(moved!.x).toBeGreaterThanOrEqual(root!.x - 1);
  expect(moved!.y).toBeGreaterThanOrEqual(root!.y - 1);
  await placeElement(page, 'Rectangle', 300, 100, 250, 250);
  const parentId = await selectedNodeId(page);
  await placeElement(page, 'Circle', 800, 150, 80, 80);
  const circle = canvas.locator('[data-element-type="circle"]');
  const circleBox = await circle.boundingBox();
  const parentBox = await canvas
    .locator(`[data-element-id="${parentId}"]`)
    .boundingBox();
  await page.mouse.move(
    circleBox!.x + circleBox!.width / 2,
    circleBox!.y + circleBox!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(parentBox!.x + 80, parentBox!.y + 80, { steps: 5 });
  await page.mouse.up();
  await expect(
    canvas.locator(
      `[data-node-children="${parentId}"] > [data-element-type="circle"]`,
    ),
  ).toHaveCount(1);
  const nestedBox = await circle.boundingBox();
  await page.mouse.move(
    nestedBox!.x + nestedBox!.width / 2,
    nestedBox!.y + nestedBox!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(root!.x - 10, root!.y + root!.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(
    canvas.locator(
      '[data-node-children="root"] > [data-element-type="circle"]',
    ),
  ).toHaveCount(1);
  expect(Math.abs((await circle.boundingBox())!.x - root!.x)).toBeLessThan(2);
  await pressKeybinding(page, studioKeys.save);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.getByLabel('Page name', { exact: true }).fill('Mobile Home');
  await pressKeybinding(page, studioKeys.save);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await newPage(page, 'About');
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page
    .getByRole('menuitem', { name: 'Mobile Home', exact: true })
    .click();
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Mobile Home',
  );
  await page.getByLabel('Page name', { exact: true }).fill('Home');
  await pressKeybinding(page, studioKeys.save);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About', exact: true }).click();
  await page.getByRole('radio', { name: 'Overview', exact: true }).click();
  const home = page.getByRole('region', {
    name: 'Overview page Home',
    exact: true,
  });
  const about = page.getByRole('region', {
    name: 'Overview page About',
    exact: true,
  });
  const homePosition = await home.getAttribute('data-board-position');
  const aboutPosition = await about.getAttribute('data-board-position');
  const handle = await page
    .getByRole('button', { name: 'Move page Home', exact: true })
    .boundingBox();
  await page.mouse.move(
    handle!.x + handle!.width / 2,
    handle!.y + handle!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    handle!.x + handle!.width / 2 + 50,
    handle!.y + handle!.height / 2 + 35,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect(home).not.toHaveAttribute('data-board-position', homePosition!);
  const nextPosition = await home.getAttribute('data-board-position');
  // Moving a page board also makes it the edited page.
  await expect(
    home.getByRole('button', { name: 'Home', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(home).toHaveAttribute('data-board-position', nextPosition!);
  await expect(about).toHaveAttribute('data-board-position', aboutPosition!);
});

test('a tablet keeps project actions and the inspector in reach', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `layout-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const workspace = await createWorkspace(page, 'Layout workspace');
  await createApplication(page, workspace, 'Layout');
  const header = page.locator('header[aria-label="Studio header"]');
  await page.setViewportSize({ width: 834, height: 1194 });
  await expect(
    header.getByRole('button', { name: 'Project actions' }),
  ).toBeInViewport({ ratio: 1 });
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await expect(inspector).toBeVisible();
  await page.getByRole('button', { name: 'Collapse inspector' }).click();
  await expect(
    page.getByRole('button', { name: 'Quick properties' }),
  ).toBeInViewport();
});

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
