import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  showProjectTools,
} from './helpers';

test('elements bound to theme tokens follow the theme until detached', async ({
  page,
}) => {
  test.setTimeout(90000);
  await createAccount(
    page,
    `tokens-${crypto.randomUUID()}@example.test`,
    'Token owner',
  );
  const workspace = await createWorkspace(page, 'Token workspace');
  await createApplication(page, workspace, 'Token test');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const root = canvas.locator('[data-element-id="root"]');
  const content = canvas.locator('[data-node-children="root"]');

  // The page is selected first. Its fill and padding take theme tokens.
  await page.getByRole('button', { name: 'Fill token' }).click();
  await page.getByRole('menuitem', { name: 'Primary', exact: true }).click();
  await expect(
    page.getByRole('status', { name: 'Fill: Primary' }),
  ).toBeVisible();
  await expect(root).toHaveCSS('background-color', 'rgb(79, 70, 229)');
  await page.getByRole('button', { name: 'Padding token' }).click();
  await page.getByRole('menuitem', { name: 'LG', exact: true }).click();
  await expect(content).toHaveCSS('padding-top', '24px');
  await expect(content).toHaveCSS('padding-left', '24px');

  // A text style sets the type until a field of it is edited.
  await placeElement(page, 'Text', 60, 60, 320, 80);
  await page.getByRole('combobox', { name: 'Text style' }).click();
  await page.getByRole('option', { name: 'Heading 1', exact: true }).click();
  await expect(page.getByLabel('Font size', { exact: true })).toHaveValue('48');
  await expect(page.getByLabel('Letter spacing', { exact: true })).toHaveValue(
    '-0.5',
  );
  await page.getByLabel('Font size', { exact: true }).fill('40');
  await expect(page.getByRole('combobox', { name: 'Text style' })).toHaveText(
    'None',
  );
  await expect(page.getByLabel('Font weight', { exact: true })).toHaveText(
    '700',
  );
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  const editor = new URL(page.url()).pathname;

  // An unsaved theme change shows on the page at once.
  await showProjectTools(page);
  await page.getByRole('link', { name: 'Theme', exact: true }).click();
  await page.getByLabel('Color 5 light', { exact: true }).fill('#ff0000');
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(editor));
  await expect(root).toHaveCSS('background-color', 'rgb(255, 0, 0)');

  // In dark colors the token takes its dark value.
  await page.getByRole('link', { name: 'Show dark colors' }).click();
  await expect(root).toHaveCSS('background-color', 'rgb(129, 140, 248)');

  // Detaching keeps the color on show as the element's own.
  // The page's empty corner, inside its padding, selects the page.
  const pageBox = (await root.boundingBox())!;
  await page.mouse.click(pageBox.x + 5, pageBox.y + 5);
  await page.getByRole('button', { name: 'Fill token' }).click();
  await page.getByRole('menuitem', { name: 'Detach fill' }).click();
  await expect(page.getByRole('button', { name: 'Fill color' })).toContainText(
    '#818cf8',
  );
  await page.getByRole('link', { name: 'Show light colors' }).click();
  await expect(root).toHaveCSS('background-color', 'rgb(129, 140, 248)');
  await expect(content).toHaveCSS('padding-top', '24px');

  // Redo can bring back a token that is gone. It detaches from every size
  // class, whichever is on show.
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fill token' }).click();
  await page.getByRole('menuitem', { name: 'Muted text' }).click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('link', { name: 'Theme', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Color 4' }).click();
  await page.getByRole('button', { name: 'Save theme' }).click();
  await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  const sizes = page.getByRole('radiogroup', { name: 'Size class' });
  await sizes.getByRole('radio', { name: 'Phone' }).click();
  await expect(page.getByText('Editing the Phone layout.')).toBeVisible();
  await page.getByRole('button', { name: 'Detach missing tokens' }).click();
  await expect(
    page.getByRole('button', { name: 'Detach missing tokens' }),
  ).toHaveCount(0);
  await sizes.getByRole('radio', { name: '(designed for)' }).click();
  await expect(
    page.getByRole('button', { name: 'Detach missing tokens' }),
  ).toHaveCount(0);

  // A token a saved page uses cannot be deleted from the theme.
  await page.getByRole('button', { name: 'Border color token' }).click();
  await page.getByRole('menuitem', { name: 'Border', exact: true }).click();
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Theme', exact: true }).click();
  await page.getByRole('button', { name: 'Delete Color 6' }).click();
  await page.getByRole('button', { name: 'Save theme' }).click();
  await expect(
    page.getByText('Theme not saved', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('A page still uses a token you deleted: Home.', {
      exact: false,
    }),
  ).toBeVisible();

  // On the page, the binding is still valid for publishing; the warning is
  // about the unsaved theme.
  await showProjectTools(page);
  await page
    .getByRole('complementary', { name: 'Project tools', exact: true })
    .getByRole('link', { name: 'Home', exact: true })
    .click();
  await page.mouse.click(pageBox.x + 5, pageBox.y + 5);
  await expect(
    page.getByText('This element uses a token deleted in the unsaved theme.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Detach missing tokens' }),
  ).toHaveCount(0);
});
