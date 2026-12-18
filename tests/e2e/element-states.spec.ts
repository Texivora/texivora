import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
} from './helpers';

test('a custom state is designed on its own, and Automatic follows its condition', async ({
  page,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  await createAccount(
    page,
    `states-${crypto.randomUUID()}@example.test`,
    'States owner',
  );
  const workspace = await createWorkspace(page, 'States workspace');
  await createApplication(page, workspace, 'Stateful page');
  const canvas = page.getByLabel('Page canvas', { exact: true });
  const switcher = page.getByRole('button', {
    name: 'Element state',
    exact: true,
  });

  // The page starts with no states, so there is nothing to switch.
  await expect(switcher).toHaveCount(0);
  // States are in the selected element's action bar.
  await canvas.locator('[data-element-id="root"]').click({
    position: { x: 10, y: 10 },
  });
  await page
    .getByRole('toolbar', { name: 'Element actions', exact: true })
    .getByRole('button', { name: 'States', exact: true })
    .click();
  const states = page.getByRole('dialog', { name: 'States', exact: true });
  // Without data, the page has only Ready.
  await expect(states.getByRole('option')).toHaveText(['Ready']);
  await states.getByRole('button', { name: 'Add state…', exact: true }).click();
  const name = states.getByLabel('State name', { exact: true });
  await name.fill('Signed in');
  await name.blur();
  await expect(switcher).toContainText('Page: Signed in');
  await expect(
    states.getByRole('option', { name: /^Signed in/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');

  // A long state name must not squeeze the editable page name away.
  await page
    .getByRole('toolbar', { name: 'Element actions', exact: true })
    .getByRole('button', { name: 'States', exact: true })
    .click();
  await name.fill('Awaiting account verification');
  await name.blur();
  await page.keyboard.press('Escape');
  const projectBar = page.getByRole('toolbar', {
    name: 'Project bar',
    exact: true,
  });
  const pageName = projectBar.getByRole('textbox', {
    name: 'Page name',
    exact: true,
  });

  for (const width of [1920, 1280, 1024, 834]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(async () => (await pageName.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(120);
    await expect
      .poll(() =>
        projectBar.evaluate((bar) => bar.scrollWidth <= bar.clientWidth),
      )
      .toBe(true);
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await page
    .getByRole('toolbar', { name: 'Element actions', exact: true })
    .getByRole('button', { name: 'States', exact: true })
    .click();
  await name.fill('Signed in');
  await name.blur();
  await page.keyboard.press('Escape');

  // Added while designing the state, it shows only in that state.
  await placeElement(page, 'Text', 50, 60, 300, 70);
  await page.getByLabel('Text content', { exact: true }).fill('Welcome back');
  const welcome = canvas.getByText('Welcome back', { exact: true });
  await expect(welcome).toBeVisible();
  await page
    .getByRole('toolbar', { name: 'Element actions', exact: true })
    .getByRole('button', { name: 'States', exact: true })
    .click();
  await expect(states.getByRole('combobox', { name: 'Show in' })).toContainText(
    'Page: Signed in',
  );
  await page.keyboard.press('Escape');

  // Its condition starts false, so Automatic shows the page without it.
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Automatic', exact: true })
    .click();
  await expect(switcher).toContainText('Automatic');
  await expect(welcome).toBeHidden();
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Signed in', exact: true })
    .click();
  await expect(welcome).toBeVisible();

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await dismissPublishOffer(page);
  await switcher.click();
  await page
    .getByRole('menuitemradio', { name: 'Automatic', exact: true })
    .click();
  await page.reload();
  await expect(switcher).toContainText('Automatic');
  await expect(welcome).toBeHidden();
});
