import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  projectResource,
  showProjectTools,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('an owner edits, keeps, saves and publishes the project theme', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `theme-${crypto.randomUUID()}@example.test`,
    'Theme owner',
  );
  const workspace = await createWorkspace(page, 'Theme workspace');
  await createApplication(page, workspace, 'Theme test');

  // Publish first, so a saved theme counts as a change to publish.
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel('Site address')
    .fill(`theme-${crypto.randomUUID().slice(0, 8)}`);
  await dialog.getByRole('switch', { name: 'Auto publish' }).click();
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(
    page.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await (await projectResource(page, 'Theme')).click();
  await expect(page).toHaveURL(/\/theme$/);
  const preview = page.getByRole('figure', { name: 'Light preview' });
  const button = preview.locator('[data-preview="button"]');
  await expect(button).toHaveCSS('background-color', 'rgb(79, 70, 229)');

  const save = page.getByRole('button', { name: 'Save theme' });

  // Primary is the fifth color. The preview follows as it is typed.
  const primary = page.getByLabel('Color 5 light', { exact: true });
  await expect(page.getByLabel('Color 5 name')).toHaveValue('Primary');
  await primary.fill('#ff0000');
  await expect(button).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  await expect(save).toBeEnabled();

  // The draft lasts across a reload until it is saved.
  await page.reload();
  await waitForHydration(page);
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await page.reload();
  await waitForHydration(page);
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeDisabled();

  // Randomizing rerolls values and keeps names; discarding returns to the save.
  await page.getByRole('button', { name: 'Randomize' }).click();
  await expect(page.getByLabel('Color 5 name')).toHaveValue('Primary');
  await expect(save).toBeEnabled();
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(primary).toHaveValue('#ff0000');
  await expect(save).toBeDisabled();

  // A token moves by dragging its handle, with the arrow keys or by clicks.
  await page
    .getByRole('button', { name: 'Reorder Color 5', exact: true })
    .dragTo(page.getByLabel('Color 2 name'));
  await expect(page.getByLabel('Color 2 name')).toHaveValue('Primary');
  await expect(page.getByLabel('Color 3 name')).toHaveValue('Surface');
  const handle = page.getByRole('button', {
    name: 'Reorder Color 2',
    exact: true,
  });
  await handle.press('ArrowUp');
  await expect(page.getByLabel('Color 1 name')).toHaveValue('Primary');
  await page
    .getByRole('button', { name: 'Reorder Color 1', exact: true })
    .click();
  await page.getByRole('button', { name: 'Move down' }).click();
  await expect(page.getByLabel('Color 2 name')).toHaveValue('Primary');
  await page.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByLabel('Color 5 name')).toHaveValue('Primary');

  // The saved theme is newer than the live release.
  await pressKeybinding(page, studioKeys.publish);
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText('Saved changes are not published yet.'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Publish changes' }).click();
  await expect(
    dialog.getByText('The live site matches your saved pages.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // From a page, the theme opens beside it, showing its preview until
  // one click opens the editor.
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expect(page).toHaveURL(/\/pages\//);

  // The canvases show dark colors from the header, and the choice is kept
  // in the address.
  await page.getByRole('link', { name: 'Show dark colors' }).click();
  await expect(page).toHaveURL(/scheme=dark/);
  await expect(
    page.getByRole('link', { name: 'Show light colors' }),
  ).toBeVisible();

  await (await projectResource(page, 'Theme')).click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: 'Open in split view', exact: true })
    .click();
  const right = page.getByRole('region', { name: 'Right pane', exact: true });
  await expect(right).toContainText('Project theme');
  await expect(
    right.getByRole('figure', { name: 'Dark preview' }),
  ).toBeVisible();
  await right.getByRole('button', { name: 'Edit the theme' }).click();
  await expect(right.getByLabel('Color 5 light', { exact: true })).toHaveValue(
    '#ff0000',
  );
});

test('each project keeps its own theme draft, even mid-edit across a reload', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `theme-tabs-${crypto.randomUUID()}@example.test`,
    'Theme tabs owner',
  );
  const workspace = await createWorkspace(page, 'Theme tabs workspace');
  await createApplication(page, workspace, 'Project Alpha');
  await (await projectResource(page, 'Theme')).click();
  await expect(page).toHaveURL(/\/theme$/);

  await page
    .getByRole('navigation', { name: 'Project navigation' })
    .getByRole('link', { name: 'New project', exact: true })
    .click();
  const creation = page.getByRole('dialog');
  await creation
    .getByRole('button', { name: /^Web app with backend Build/ })
    .click();
  await creation
    .getByRole('button', { name: 'Theme tabs workspace', exact: true })
    .click();
  await creation.getByLabel('Project name').fill('Project Beta');
  await creation
    .getByRole('button', { name: 'Create project', exact: true })
    .click();
  await expect(page.getByText('Project Beta').first()).toBeVisible();
  await (await projectResource(page, 'Theme')).click();
  await expect(page).toHaveURL(/\/theme$/);
  const alpha = page.getByRole('tab', { name: 'Theme · Project Alpha' });
  const beta = page.getByRole('tab', { name: 'Theme · Project Beta' });

  // Both themes are at their first revision. A change to Alpha's stays
  // in Alpha.
  const primary = page.getByLabel('Color 5 light', { exact: true });
  const save = page.getByRole('button', { name: 'Save theme' });
  await alpha.click();
  await primary.fill('#ff0000');
  await expect(save).toBeEnabled();
  await beta.click();
  await expect(primary).toHaveValue('#4f46e5');
  await expect(save).toBeDisabled();

  // A draft with a half-typed color survives a reload.
  await page.getByLabel('Color 1 name').fill('Ink');
  await page.getByLabel('Color 2 light', { exact: true }).fill('#');
  await page.reload();
  await waitForHydration(page);
  await expect(page.getByLabel('Color 1 name')).toHaveValue('Ink');
  await expect(page.getByLabel('Color 2 light', { exact: true })).toHaveValue(
    '#',
  );
});

test('text gets a font that someone uploaded, until it is removed', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `fonts-${crypto.randomUUID()}@example.test`,
    'Fonts owner',
  );
  const workspace = await createWorkspace(page, 'Fonts workspace');
  await createApplication(page, workspace, 'Fonts test');
  await (await projectResource(page, 'Theme')).click();

  await page.getByRole('button', { name: 'Add font' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a font' });
  await dialog.getByRole('button', { name: 'upload your own' }).click();
  const upload = page.getByRole('dialog', { name: 'Upload a font' });
  await upload.getByLabel('Files').setInputFiles({
    name: 'AcmeSans-Bold.woff2',
    mimeType: 'font/woff2',
    buffer: Buffer.from('wOF2 is enough to look like one'),
  });
  // The name of the file says all of this.
  await expect(upload.getByLabel('Name')).toHaveValue('Acme Sans');
  await expect(upload.getByLabel('Weight of AcmeSans-Bold.woff2')).toHaveText(
    '700',
  );
  await upload.getByRole('button', { name: 'Add font' }).click();
  await page
    .getByRole('dialog', { name: 'Add a font' })
    .getByRole('button', { name: 'Done' })
    .click();

  const added = page.getByRole('region', { name: 'Fonts' });
  await expect(added.getByText('Acme Sans')).toBeVisible();
  const font = page.getByRole('combobox', {
    name: 'Text style 1 font',
    exact: true,
  });
  await font.click();
  await page.getByRole('option', { name: 'Acme Sans' }).click();
  await expect(
    page
      .getByRole('figure', { name: 'Light preview' })
      .getByText('Heading', { exact: true }),
  ).toHaveCSS('font-family', '"Acme Sans", sans-serif');

  // The text keeps it, and nothing else can take it.
  await added.getByRole('button', { name: 'Remove Acme Sans' }).click();
  await expect(added.getByText('Acme Sans')).toHaveCount(0);
  await expect(font).toHaveText('Acme Sans');
  await page
    .getByRole('combobox', { name: 'Text style 2 font', exact: true })
    .click();
  await expect(page.getByRole('option', { name: 'Georgia' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Acme Sans' })).toHaveCount(0);
});
