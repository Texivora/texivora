import { expect, test } from '@playwright/test';
import { sitesOrigin } from '../../scripts/browser-config.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  placeElement,
  waitForHydration,
} from './helpers';

test('an owner links words in a sentence, edits around them and publishes', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await createAccount(
    page,
    `text-links-${crypto.randomUUID()}@example.test`,
    'Links owner',
  );
  const workspace = await createWorkspace(page, 'Text links workspace');
  await createApplication(page, workspace, 'Links site');
  const editorUrl = page.url().split('?')[0];
  await placeElement(page, 'Text', 80, 80, 400, 100);
  const content = page.getByLabel('Text content');
  await content.fill('Read the guide before you start');

  // Select "guide" and link it.
  const canvas = page.getByLabel('Page canvas', { exact: true });
  await canvas.locator('[data-element-type="text"]').dblclick();
  const editor = canvas.getByRole('textbox', { name: 'Edit text' });
  await expect(editor).toBeFocused();
  await page.keyboard.press('Home');

  for (let index = 0; index < 'Read the '.length; index += 1) {
    await page.keyboard.press('ArrowRight');
  }

  for (let index = 0; index < 'guide'.length; index += 1) {
    await page.keyboard.press('Shift+ArrowRight');
  }

  const form = page.getByRole('dialog', { name: 'Link words' });
  // The keyboard reaches the button from the selected words.
  await page.keyboard.press('Tab');
  await expect(
    form.getByRole('button', { name: 'Link', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await form.getByLabel('Link URL').fill('https://example.com/guide');
  await page.keyboard.press('Enter');
  await expect(editor).toHaveCount(0);
  const link = canvas.getByRole('button', { name: 'Link guide' });
  await expect(link).toBeVisible();

  // Editing the sentence keeps the link on its words.
  await expect(content).toHaveValue('Read the guide before you start');
  await content.fill('First, read the guide before you start');
  await expect(link).toHaveText('guide');
  await link.click();
  await expect(page.getByLabel('Link URL')).toHaveValue(
    'https://example.com/guide',
  );
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  const slug = `links-${crypto.randomUUID().slice(0, 8)}`;
  await dialog.getByLabel('Site address').fill(slug);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  // It is slower than the rest while other specs run.
  await expect(
    page.getByText('The live site matches your saved pages.'),
  ).toBeVisible({
    timeout: 15000,
  });

  // Preview reads the saved page again, and its links open.
  await page.goto(`${editorUrl}?view=preview`);
  await waitForHydration(page);
  await expect(
    canvas.getByRole('link', { name: 'guide', exact: true }),
  ).toHaveAttribute('href', 'https://example.com/guide');

  const site = await context.newPage();
  await site.goto(`http://${slug}.localhost:${new URL(sitesOrigin).port}`);
  await expect(site.locator('p')).toHaveText(
    'First, read the guide before you start',
  );
  await expect(
    site.getByRole('link', { name: 'guide', exact: true }),
  ).toHaveAttribute('href', 'https://example.com/guide');
});
