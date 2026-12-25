import { expect, type Page, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  pageWidth,
  placeElement,
  selectedNodeId,
  showProjectTools,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

// The sidebar adds pages in every canvas view.
async function addPage(page: Page, name: string) {
  await showProjectTools(page);
  await page
    .getByRole('navigation', { name: 'Pages', exact: true })
    .getByRole('button', { name: 'Add page', exact: true })
    .click();
  await page.getByLabel('New page name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Create page', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'New page', exact: true }),
  ).toHaveCount(0);
  // The overlay keeps intercepting pointer input until its exit animation ends.
  await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(0);
}

async function setup(page: Page) {
  await createAccount(
    page,
    `landing-${crypto.randomUUID()}@example.test`,
    'Landing owner',
  );
  const workspace = await createWorkspace(page, 'Landing studio');
  await createApplication(page, workspace, 'Landing website');
  await expect(page.getByLabel('Page canvas', { exact: true })).toBeVisible();

  return new URL(page.url()).pathname;
}

test('builds and saves a scrollable landing page with layers, groups, typography and page actions', async ({
  page,
}) => {
  test.setTimeout(120000);
  const home = await setup(page);
  await freePage(page);
  await addPage(page, 'About');
  const about = new URL(page.url()).pathname;
  const aboutId = about.split('/').at(-1)!;
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Home', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(home));
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await placeElement(page, 'Rectangle', 80, 80, 360, 160);
  const heroId = (await selectedNodeId(page))!;
  const hero = canvas.locator(`[data-element-id="${heroId}"]`);
  await page.getByLabel('Shape text').fill('A better way to build');
  const before = await hero.boundingBox();
  await page.mouse.move(before!.x + 10, before!.y + 10);
  await page.mouse.down();
  await page.mouse.move(before!.x + 75, before!.y + 55, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () =>
      Number(await page.getByLabel('Position X', { exact: true }).inputValue()),
    )
    .toBeGreaterThan(100);
  await expect
    .poll(async () =>
      Number(await page.getByLabel('Position Y', { exact: true }).inputValue()),
    )
    .toBeGreaterThan(90);
  await placeElement(page, 'Text', 80, 360, 500, 100);
  const headingId = (await selectedNodeId(page))!;
  await page.getByLabel('Text content').fill('Your next idea starts here');
  await page.getByLabel('Font size', { exact: true }).fill('48');
  await page
    .getByRole('combobox', { name: 'Font family', exact: true })
    .click();
  await page.getByRole('option', { name: 'Georgia', exact: true }).click();
  await expect(canvas.locator(`[data-element-id="${headingId}"]`)).toHaveCSS(
    'font-size',
    '48px',
  );
  await hero.click({ position: { x: 5, y: 5 } });
  await canvas
    .locator(`[data-element-id="${headingId}"]`)
    .click({ modifiers: ['Shift'], position: { x: 5, y: 5 } });
  await expect(
    page.getByText('2 elements selected', { exact: true }),
  ).toBeVisible();
  await pressKeybinding(page, 'Mod+G');
  await expect(canvas.locator('[data-element-group]')).toHaveCount(1);
  await expect(
    canvas.locator(
      '[data-element-group] > [data-node-children] > [data-element-id]',
    ),
  ).toHaveCount(2);
  await showProjectTools(page);
  const tree = page.getByRole('tree', { name: 'Page layers' });
  await expect(
    tree.getByRole('treeitem', { name: 'Group', exact: true }),
  ).toBeVisible();
  await pressKeybinding(page, 'Mod+Shift+G');
  await expect(canvas.locator('[data-element-group]')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Toggle project sidebar', exact: true })
    .click();
  await placeElement(page, 'Rectangle', 80, 550, 240, 64);
  await page.getByLabel('Shape text').fill('Get started');
  await page.getByLabel('Layer name', { exact: true }).fill('Primary CTA');
  await page.getByLabel('Layer name', { exact: true }).blur();
  await page
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Go to page', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Destination page', exact: true })
    .click();
  await page.getByRole('option', { name: 'About', exact: true }).click();
  await placeElement(page, 'Text', 500, 640, 240, 80);
  await page.getByLabel('Text content').fill('The footer');
  await page.getByLabel('Position Y', { exact: true }).fill('2400');
  await page.getByLabel('Position Y', { exact: true }).blur();
  await expect
    .poll(
      async () =>
        await canvas
          .locator('[data-element-id="root"]')
          .evaluate((element) =>
            element instanceof HTMLElement ? element.offsetHeight : 0,
          ),
    )
    .toBeGreaterThanOrEqual(2480);
  await pressKeybinding(page, studioKeys.save);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await page.reload();
  await waitForHydration(page);
  await expect(canvas.getByText('The footer', { exact: true })).toBeVisible();
  await expect(canvas.locator(`[data-element-id="${headingId}"]`)).toHaveCSS(
    'font-size',
    '48px',
  );
  await page.getByRole('button', { name: 'Preview page', exact: true }).click();
  await page.getByRole('button', { name: 'Primary CTA', exact: true }).click();
  await expect
    .poll(() => new URL(page.url()).pathname.split('/').at(-1))
    .toBe(aboutId);
  await expect(page).toHaveURL(/view=preview/);
});

test('overview preserves drafts while adding, drawing, moving and deleting pages; split panes can show the same page', async ({
  page,
}) => {
  test.setTimeout(120000);
  const home = await setup(page);
  await placeElement(page, 'Text', 80, 80, 320, 100);
  await page.getByLabel('Text content').fill('Unsaved Home heading');
  await page.getByLabel('Text content').blur();
  await page.getByRole('radio', { name: 'Overview', exact: true }).click();
  await addPage(page, 'About');
  await expect.poll(() => new URL(page.url()).pathname).toBe(home);
  await expect(page).toHaveURL(/canvas=overview/);
  await expect(
    page.getByRole('region', { name: 'Overview page About', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Canvas zoom', exact: true })
    .click();
  await page.getByRole('option', { name: '25%', exact: true }).click();
  await page.getByRole('button', { name: 'Rectangle', exact: true }).click();
  const aboutBoard = page.getByRole('region', {
    name: 'Overview page About',
    exact: true,
  });
  const aboutRoot = aboutBoard.locator('[data-element-id="root"]');
  const bounds = await aboutRoot.boundingBox();
  const scale = bounds!.width / (await pageWidth(aboutRoot));
  await page.mouse.move(bounds!.x + 200 * scale, bounds!.y + 150 * scale);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + 440 * scale, bounds!.y + 270 * scale, {
    steps: 6,
  });
  await page.mouse.up();
  await expect(
    aboutBoard.getByRole('button', { name: 'About', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/canvas=overview/);
  await expect(
    page.getByText('Unsaved Home heading', { exact: true }),
  ).toBeVisible();
  await addPage(page, 'Contact');
  // Adding a page in Overview keeps editing the current one.
  await expect(
    aboutBoard.getByRole('button', { name: 'About', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const position = await aboutBoard.getAttribute('data-board-position');
  const root = await aboutBoard
    .locator('[data-element-id="root"]')
    .boundingBox();
  await page.mouse.move(root!.x + 900 * scale, root!.y + 600 * scale);
  await page.mouse.down();
  await page.mouse.move(
    root!.x + 900 * scale + 65,
    root!.y + 600 * scale + 45,
    { steps: 6 },
  );
  await page.mouse.up();
  await expect(aboutBoard).not.toHaveAttribute(
    'data-board-position',
    position!,
  );
  const viewport = page.getByRole('region', {
    name: 'Overview canvas',
    exact: true,
  });
  const viewportBounds = await viewport.boundingBox();
  await page.mouse.move(
    viewportBounds!.x + viewportBounds!.width - 80,
    viewportBounds!.y + 150,
  );
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(viewportBounds!.x + 120, viewportBounds!.y + 100, {
    steps: 6,
  });
  await page.mouse.up({ button: 'middle' });
  await expect
    .poll(() => viewport.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  await page.getByRole('radio', { name: 'Split view', exact: true }).click();
  await page
    .getByRole('button', { name: 'Open About in split view', exact: true })
    .click();
  await expect(
    page.getByRole('region', { name: 'Left canvas', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Right canvas', exact: true }),
  ).toBeVisible();
  // Open in split view puts Home in the pane not being edited.
  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('link', { name: 'Home', exact: true })
    .click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Open in split view', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Right canvas', exact: true })
      .getByText('Unsaved Home heading', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Close Home pane', exact: true })
    .click();
  await expect(
    page.getByRole('group', { name: 'Split view', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'About',
  );
  await page.getByRole('radio', { name: 'Overview', exact: true }).click();
  const contact = page.getByRole('region', {
    name: 'Overview page Contact',
    exact: true,
  });
  await contact
    .getByRole('button', { name: 'Edit Contact', exact: true })
    .click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Delete page', exact: true })
    .click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete page', exact: true })
    .click();
  await expect(contact).toHaveCount(0);
  await expect(
    page.getByText('Unsaved Home heading', { exact: true }),
  ).toBeVisible();
});

test('preview follows the deepest action and Overview groups the edited page @polish', async ({
  page,
}) => {
  test.setTimeout(120000);
  await setup(page);
  await freePage(page);
  await addPage(page, 'About');
  const aboutId = new URL(page.url()).pathname.split('/').at(-1)!;
  await page.getByRole('button', { name: 'Switch page', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Home', exact: true }).click();
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await placeElement(page, 'Rectangle', 80, 80, 600, 300);
  await page.getByLabel('Layer name', { exact: true }).fill('Card');
  await page.getByLabel('Layer name', { exact: true }).blur();
  await page
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Open link', exact: true }).click();
  await page.getByLabel('Link URL', { exact: true }).fill('#footer');
  await page.getByLabel('Link URL', { exact: true }).blur();
  const cardId = (await selectedNodeId(page))!;
  await placeElement(page, 'Rectangle', 120, 120, 200, 60);
  await expect(
    canvas.locator(
      `[data-element-id="${cardId}"] > [data-node-children] > [data-element-id]`,
    ),
  ).toHaveCount(1);
  await page.getByLabel('Layer name', { exact: true }).fill('Card CTA');
  await page.getByLabel('Layer name', { exact: true }).blur();
  await page
    .getByRole('combobox', { name: 'Click action', exact: true })
    .click();
  await page.getByRole('option', { name: 'Go to page', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Destination page', exact: true })
    .click();
  await page.getByRole('option', { name: 'About', exact: true }).click();
  await page.getByRole('button', { name: 'Preview page', exact: true }).click();
  await page.getByRole('button', { name: 'Card CTA', exact: true }).click();
  await expect
    .poll(() => new URL(page.url()).pathname.split('/').at(-1))
    .toBe(aboutId);

  await page.getByRole('button', { name: 'Edit page', exact: true }).click();
  await freePage(page);
  await placeElement(page, 'Rectangle', 80, 80, 160, 100);
  const first = (await selectedNodeId(page))!;
  await placeElement(page, 'Rectangle', 320, 80, 160, 100);
  await page.getByRole('radio', { name: 'Overview', exact: true }).click();
  // The edited page is not the first board, so grouping must measure its own canvas.
  await expect(page.getByLabel('Preview Home', { exact: true })).toBeVisible();
  await canvas
    .locator(`[data-element-id="${first}"]`)
    .click({ modifiers: ['Shift'], position: { x: 5, y: 5 } });
  await expect(
    page.getByText('2 elements selected', { exact: true }),
  ).toBeVisible();
  await pressKeybinding(page, 'Mod+G');
  await expect(canvas.locator('[data-element-group]')).toHaveCount(1);
});

test('deletes the open page from the project sidebar', async ({ page }) => {
  await setup(page);
  await addPage(page, 'Pricing');
  await showProjectTools(page);
  const pages = page.getByRole('navigation', { name: 'Pages', exact: true });
  await expect(
    pages.getByRole('button', { name: 'Delete Home', exact: true }),
  ).toBeAttached();
  await pages.getByRole('link', { name: 'Pricing', exact: true }).hover();
  await pages
    .getByRole('button', { name: 'Delete Pricing', exact: true })
    .click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete page', exact: true })
    .click();
  await expect(
    pages.getByRole('link', { name: 'Pricing', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
    'Home',
  );
  // The last page cannot be deleted.
  await expect(
    pages.getByRole('button', { name: 'Delete Home', exact: true }),
  ).toHaveCount(0);
});

test('each page keeps its undo history and zoom while switching pages', async ({
  page,
}) => {
  test.setTimeout(90000);
  await setup(page);
  await addPage(page, 'About');

  async function switchTo(name: string) {
    await page
      .getByRole('button', { name: 'Switch page', exact: true })
      .click();
    await page.getByRole('menuitem', { name, exact: true }).click();
    await expect(page.getByLabel('Page name', { exact: true })).toHaveValue(
      name,
    );
  }

  async function zoomTo(level: string) {
    await page
      .getByRole('combobox', { name: 'Canvas zoom', exact: true })
      .click();
    await page.getByRole('option', { name: level, exact: true }).click();
  }

  const zoom = page.getByRole('combobox', { name: 'Canvas zoom', exact: true });
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await switchTo('Home');
  await placeElement(page, 'Rectangle', 80, 80, 200, 120);
  const id = (await selectedNodeId(page))!;
  await zoomTo('50%');
  await switchTo('About');
  await expect(undo).toBeDisabled();
  await zoomTo('200%');
  await switchTo('Home');
  await expect(zoom).toHaveText('50%');
  await expect(undo).toBeEnabled();
  const element = page
    .getByLabel('Page canvas', { exact: true })
    .locator(`[data-element-id="${id}"]`);
  await expect(element).toHaveCount(1);

  // Drawing can take more than one step; undo them all.
  while (await undo.isEnabled()) {
    await undo.click();
  }

  await expect(element).toHaveCount(0);
  await switchTo('About');
  await expect(zoom).toHaveText('200%');
});

test('clicks select groups, double-clicks step in and dragging moves the group', async ({
  page,
}) => {
  await setup(page);
  await freePage(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const selected = () => selectedNodeId(page);
  await placeElement(page, 'Rectangle', 80, 80, 160, 100);
  const firstId = (await selected())!;
  await placeElement(page, 'Rectangle', 320, 80, 160, 100);
  const secondId = (await selected())!;
  const first = canvas.locator(`[data-element-id="${firstId}"]`);
  const second = canvas.locator(`[data-element-id="${secondId}"]`);
  await first.click({ modifiers: ['Shift'], position: { x: 5, y: 5 } });
  await expect(
    page.getByText('2 elements selected', { exact: true }),
  ).toBeVisible();
  await pressKeybinding(page, 'Mod+G');
  const group = canvas.locator('[data-element-group]');
  await expect(group).toHaveCount(1);
  const groupId = (await group.getAttribute('data-element-id'))!;

  // A click on an element in the group selects the group.
  await canvas
    .locator('[data-element-id="root"]')
    .click({ position: { x: 5, y: 5 } });
  await first.click({ position: { x: 10, y: 10 } });
  await expect.poll(selected).toBe(groupId);

  // Dragging an element in the group moves the whole group.
  const [firstBefore, secondBefore] = [
    (await first.boundingBox())!,
    (await second.boundingBox())!,
  ];
  await page.mouse.move(firstBefore.x + 10, firstBefore.y + 10);
  await page.mouse.down();
  await page.mouse.move(firstBefore.x + 70, firstBefore.y + 50, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await second.boundingBox())!.x)
    .toBeGreaterThan(secondBefore.x + 30);
  const [firstAfter, secondAfter] = [
    (await first.boundingBox())!,
    (await second.boundingBox())!,
  ];
  expect(
    Math.abs(firstAfter.x - firstBefore.x - (secondAfter.x - secondBefore.x)),
  ).toBeLessThan(2);
  expect(
    Math.abs(firstAfter.y - firstBefore.y - (secondAfter.y - secondBefore.y)),
  ).toBeLessThan(2);
  await expect(
    group.locator(':scope > [data-node-children] > [data-element-id]'),
  ).toHaveCount(2);
  await expect.poll(selected).toBe(groupId);

  // Double-click steps into the group; siblings then stay at that level.
  await first.dblclick({ position: { x: 10, y: 10 } });
  await expect.poll(selected).toBe(firstId);
  await second.click({ position: { x: 10, y: 10 } });
  await expect.poll(selected).toBe(secondId);

  // Clicking outside the group returns to top-level selection.
  await canvas
    .locator('[data-element-id="root"]')
    .click({ position: { x: 5, y: 5 } });
  await second.click({ position: { x: 10, y: 10 } });
  await expect.poll(selected).toBe(groupId);

  // Ctrl/Cmd-click selects the element itself.
  await first.click({
    modifiers: ['ControlOrMeta'],
    position: { x: 10, y: 10 },
  });
  await expect.poll(selected).toBe(firstId);
});
