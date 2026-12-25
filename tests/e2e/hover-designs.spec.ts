import { expect, type Locator, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  waitForHydration,
} from './helpers';

const red = 'rgb(255, 0, 0)';
const blue = 'rgb(0, 0, 255)';

/** Checks that a card and its title change under the pointer and keyboard. */
async function expectHover(card: Locator, title: Locator, link: Locator) {
  const window = card.page().viewportSize()!;
  const away = { x: window.width - 2, y: window.height - 2 };
  // The card can be where the pointer already is when the page opens.
  await card.page().mouse.move(away.x, away.y);
  await expect(card).not.toHaveCSS('outline-color', red);
  await expect(title).not.toHaveCSS('color', blue);
  await link.hover();
  await expect(card).toHaveCSS('outline-color', red);
  // The card takes the pointer for its title, which changes with it.
  await expect(title).toHaveCSS('color', blue);
  await card.page().mouse.move(away.x, away.y);
  await expect(card).not.toHaveCSS('outline-color', red);
  await card.page().keyboard.press('Tab');
  await link.focus();
  await expect(card).toHaveCSS('outline-color', red);
}

test('an owner designs how a linked card changes on hover and publishes it', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `hover-${crypto.randomUUID()}@example.test`,
    'Hover owner',
  );
  const workspace = await createWorkspace(page, 'Hover workspace');
  await createApplication(page, workspace, 'Hover site');
  const editorUrl = page.url().split('?')[0];
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const inspector = page.getByLabel('Element inspector');

  async function hoverColor(field: string, hex: string) {
    await inspector.getByRole('radio', { name: 'Hover' }).click();
    await inspector.getByRole('button', { name: field, exact: true }).click();
    const value = page.getByLabel('Hex value', { exact: true });
    await value.fill(hex);
    await page.keyboard.press('Escape');
    // The picker fades out, and the next one can open before it is gone.
    await expect(value).toHaveCount(0);
  }

  await placeElement(page, 'Rectangle', 80, 80, 320, 200);
  const card = canvas.locator('[data-element-type="rectangle"]').last();
  await inspector.getByLabel('Click action').click();
  await page.getByRole('option', { name: 'Open link' }).click();
  await inspector.getByLabel('Link URL').fill('https://example.com/post');
  await inspector.getByLabel('Link URL').blur();
  await hoverColor('Border color', '#ff0000');
  // A border the card did not have yet starts thin, and shows at once.
  await expect(inspector.getByLabel('Border width')).toHaveValue('1');
  await expect(card.locator('[data-hover-border]')).toBeVisible();
  await hoverColor('Text color', '#0000ff');

  await placeElement(page, 'Text', 110, 110, 200, 60);
  await expect(card.locator('[data-hover-border]')).toHaveCount(0);
  await inspector.getByLabel('Text content').fill('A post');
  const title = canvas.locator('[data-element-type="text"]');
  // A title with a color of its own takes the card's on hover.
  await inspector
    .getByRole('button', { name: 'Text color', exact: true })
    .click();
  await page.getByLabel('Hex value', { exact: true }).fill('#00ff00');
  await page.keyboard.press('Escape');
  await inspector.getByRole('radio', { name: 'Hover' }).click();
  await inspector.getByRole('button', { name: 'Text color token' }).click();
  await page.getByRole('menuitem', { name: 'Inherit from parent' }).click();
  await expect(
    inspector.getByRole('button', { name: 'Text color', exact: true }),
  ).toHaveText('Inherited');
  await expect(title).toHaveCSS('color', blue);
  await inspector.getByRole('radio', { name: 'Normal' }).click();
  await expect(title).not.toHaveCSS('color', blue);

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `hover-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Site published', { exact: true })).toBeVisible();

  await page.goto(`${editorUrl}?view=preview`);
  await waitForHydration(page);
  await expectHover(card, title, canvas.getByRole('link'));

  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  const link = site.getByRole('link');
  await expectHover(
    link.locator('..'),
    site.getByText('A post').locator('..'),
    link,
  );
});
