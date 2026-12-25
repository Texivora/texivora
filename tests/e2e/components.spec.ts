import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  freePage,
  placeElement,
  waitForHydration,
} from './helpers';
import { pressKeybinding } from './keybindings';

test('a component’s main design reaches every copy, and each copy keeps its props', async ({
  page,
}) => {
  test.setTimeout(240000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `components-${crypto.randomUUID()}@example.test`,
    'Components owner',
  );
  const workspace = await createWorkspace(page, 'Components workspace');
  await createApplication(page, workspace, 'Component page');
  await freePage(page);
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const bar = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  const copies = canvas.locator('[data-element-type="component"]');

  // A text becomes a component, and a copy takes its place.
  await placeElement(page, 'Text', 50, 60, 300, 70);
  await page.getByLabel('Text content', { exact: true }).fill('Hello');
  await bar
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await expect(copies).toHaveCount(1);
  await expect(copies.first()).toContainText('Hello');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  const beforeMove = await copies.first().boundingBox();
  expect(beforeMove).not.toBeNull();
  await copies.first().click();
  await page.mouse.move(
    beforeMove!.x + beforeMove!.width / 2,
    beforeMove!.y + beforeMove!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    beforeMove!.x + beforeMove!.width / 2 + 60,
    beforeMove!.y + beforeMove!.height / 2 + 50,
    { steps: 12 },
  );
  await page.mouse.up();
  await expect(copies).toHaveCount(1);
  await expect
    .poll(async () => (await copies.first().boundingBox())!.x)
    .toBeGreaterThan(beforeMove!.x + 10);
  await expect(
    bar.getByRole('link', { name: 'Edit component', exact: true }),
  ).toBeVisible();

  // In its main design, the text becomes a prop.
  await bar.getByRole('link', { name: 'Edit component', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Save component', exact: true }),
  ).toBeVisible();
  await canvas.locator('[data-element-type="text"]').click();
  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await props
    .getByRole('button', { name: 'Create a prop', exact: true })
    .click();
  await props
    .getByRole('textbox', { name: 'New prop name', exact: true })
    .fill('Title');
  await props.getByRole('button', { name: 'Add prop', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Title', exact: true });
  await props.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(settings.getByLabel('Prop name', { exact: true })).toHaveValue(
    'Title',
  );
  await settings
    .getByRole('button', { name: 'Use on selected element' })
    .click();
  await settings
    .getByRole('textbox', { name: 'Sample', exact: true })
    .fill('Mock headline');
  await expect(canvas).toContainText('Mock headline');
  await settings.getByRole('textbox', { name: 'Sample', exact: true }).fill('');
  await expect(canvas).toContainText('Hello');
  await props.getByRole('button', { name: 'Close props', exact: true }).click();
  await expect(canvas).toContainText('Hello');
  await page
    .getByRole('button', { name: 'Save component', exact: true })
    .click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // Back on the page, a second copy says something else.
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await expect(copies).toHaveCount(1);
  await canvas.locator('[data-element-id="root"]').click({
    position: { x: 10, y: 10 },
  });
  await page
    .getByTestId('data-content')
    .getByRole('button', { name: 'Components', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Components', exact: true })
    .getByRole('button', { name: 'Component', exact: true })
    .click();
  await expect(copies).toHaveCount(2);
  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  await props.getByRole('button', { name: 'Title', exact: true }).click();
  await settings
    .getByLabel('Value in this copy', { exact: true })
    .fill('World');
  await props.getByRole('button', { name: 'Close props', exact: true }).click();
  await expect(copies.nth(0)).toContainText('Hello');
  await expect(copies.nth(1)).toContainText('World');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The main design gains a second text, which every copy shows with its
  // own value.
  await copies.first().click();
  await bar.getByRole('link', { name: 'Edit component', exact: true }).click();
  await canvas.locator('[data-element-type="text"]').click();
  await pressKeybinding(page, 'Mod+D');
  await expect(canvas.getByText('Hello', { exact: true })).toHaveCount(2);
  await page
    .getByRole('button', { name: 'Save component', exact: true })
    .click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await expect(copies.nth(0).getByText('Hello', { exact: true })).toHaveCount(
    2,
  );
  await expect(copies.nth(1).getByText('World', { exact: true })).toHaveCount(
    2,
  );

  // The props popover follows the action bar as the canvas is zoomed and panned.
  await page
    .getByRole('region', { name: 'Components', exact: true })
    .getByRole('link', { name: 'Component', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Save component', exact: true }),
  ).toBeVisible();
  await canvas
    .locator('[data-element-type="text"]')
    .last()
    .click({ position: { x: 4, y: 4 } });
  const viewport = page.locator('[data-canvas-viewport]').first();
  const viewportBox = (await viewport.boundingBox())!;
  await page.mouse.move(
    viewportBox.x + viewportBox.width / 2,
    viewportBox.y + viewportBox.height / 2,
  );
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -600);
  await page.keyboard.up('Control');
  await page.mouse.wheel(300, 300);
  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  await props.getByRole('button', { name: 'Title', exact: true }).click();
  await expect(settings.getByLabel('Prop name', { exact: true })).toBeVisible();
  await expect(settings).toBeInViewport();
  await props.getByRole('button', { name: 'Close props', exact: true }).click();

  // Both stay after reloading.
  await page.getByRole('link', { name: 'Page', exact: true }).click();
  await page.reload();
  await waitForHydration(page);
  await expect(copies).toHaveCount(2);
  await expect(copies.nth(1).getByText('World', { exact: true })).toHaveCount(
    2,
  );
});

test('edits to a component and its page undo in order, and unsaved ones survive a reload', async ({
  page,
}) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `component-undo-${crypto.randomUUID()}@example.test`,
    'Undo owner',
  );
  const workspace = await createWorkspace(page, 'Undo workspace');
  await createApplication(page, workspace, 'Undo page');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const bar = page.getByRole('toolbar', {
    name: 'Element actions',
    exact: true,
  });
  const props = page.getByRole('dialog', { name: 'Props', exact: true });
  await placeElement(page, 'Rectangle', 60, 60, 300, 260);
  await bar
    .getByRole('button', { name: 'Make component', exact: true })
    .click();
  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  await props
    .getByRole('button', { name: 'Create a prop', exact: true })
    .click();
  await props
    .getByRole('textbox', { name: 'New prop name', exact: true })
    .fill('Title');
  await props.getByRole('button', { name: 'Add prop', exact: true }).click();
  await props.getByRole('button', { name: 'Save props', exact: true }).click();
  await expect(props).toHaveCount(0);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);

  // Placing the prop changes the component; its value changes the page.
  const copy = canvas.locator('[data-element-type="component"]').first();
  await copy.click();
  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  const title = props.getByRole('button', { name: 'Title', exact: true });
  const box = (await copy.boundingBox())!;
  await title.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 20, { steps: 10 });
  await page.mouse.up();
  const placed = canvas.locator('[data-prop-target][data-element-type="text"]');
  await expect(placed).toHaveText('Title');

  // Not saved yet, the placed prop is still there after a reload.
  await page.reload();
  await waitForHydration(page);
  await expect(placed).toHaveText('Title');

  await bar.getByRole('tab', { name: 'Props', exact: true }).click();
  await title.click();
  const settings = page.getByRole('dialog', { name: 'Title', exact: true });
  await settings.getByLabel('Prop name', { exact: true }).fill('Heading');
  await page.getByLabel('Value in this copy', { exact: true }).fill('World');
  await expect(placed).toHaveText('World');
  await props.getByRole('button', { name: 'Close props', exact: true }).click();

  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  const redo = page.getByRole('button', { name: 'Redo', exact: true });
  await undo.click();
  await expect(placed).toHaveText('Heading');
  await undo.click();
  await expect(placed).toHaveText('Title');
  await redo.click();
  await expect(placed).toHaveText('Heading');
  await redo.click();
  await expect(placed).toHaveText('World');
});
