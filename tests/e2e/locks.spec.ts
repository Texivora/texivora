import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  emailLink,
  placeElement,
  waitForHydration,
} from './helpers';

test('an owner locks one element and hides another from designers', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `locked-${suffix}@example.test`;
  await createAccount(page, `locks-owner-${suffix}@example.test`, 'Owner');
  const workspaceUrl = await createWorkspace(page, `Locks ${suffix}`);
  const pageUrl = await createApplication(page, workspaceUrl, 'Bakery');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });

  for (const [name, y] of [
    ['Hero', 60],
    ['Footer', 240],
    ['Prices', 420],
  ] as const) {
    await placeElement(page, 'Text', 60, y);
    await inspector.getByLabel('Layer name').fill(name);
    await inspector.getByLabel('Layer name').press('Tab');
  }

  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);
  await inspector.getByRole('button', { name: 'Choose who sees this' }).click();
  await page.getByRole('checkbox', { name: 'Designer', exact: true }).click();
  await expect(
    page
      .getByRole('treeitem', { name: 'Prices' })
      .getByLabel('Hidden from a role'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Footer', exact: true }).click();
  await inspector.getByRole('button', { name: 'Lock element' }).click();
  await page.getByRole('checkbox', { name: 'Everything', exact: true }).click();
  await expect(
    page.getByRole('treeitem', { name: 'Footer' }).getByLabel('Locked'),
  ).toBeVisible();

  await page.goto(`${pageUrl.split('/apps/')[0]}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
  await page.getByRole('combobox', { name: 'Invitation role' }).click();
  await page.getByRole('option', { name: /^Designer/ }).click();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await emailLink(
    page,
    email,
    'An application has been shared with you',
  );

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const designer = await context.newPage();
  await createAccount(designer, email, 'Designer');
  await designer.goto(link);
  await waitForHydration(designer);
  await designer.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(
    designer.getByRole('heading', { name: 'Bakery', exact: true, level: 1 }),
  ).toBeVisible();
  await designer.goto(pageUrl);
  await waitForHydration(designer);

  const layers = designer.getByRole('tree', { name: 'Page layers' });
  const footer = layers.getByRole('treeitem', { name: 'Footer' });
  await expect(footer).toBeVisible();
  await expect(layers.getByRole('treeitem', { name: 'Prices' })).toHaveCount(0);
  await footer.getByRole('button', { name: 'Footer', exact: true }).click();
  await designer.keyboard.press('Delete');
  await expect(
    designer.getByText('The owner of this workspace locked “Footer”'),
  ).toBeVisible();
  await expect(footer).toBeVisible();

  await layers.getByRole('button', { name: 'Hero', exact: true }).click();
  await designer.keyboard.press('Delete');
  await expect(layers.getByRole('treeitem', { name: 'Hero' })).toHaveCount(0);
  await designer
    .getByRole('button', { name: 'Save page', exact: true })
    .click();
  await dismissPublishOffer(designer);
  await designer.reload();
  await waitForHydration(designer);
  await expect(footer).toBeVisible();
  await expect(layers.getByRole('treeitem', { name: 'Hero' })).toHaveCount(0);

  // What the designer can't see is still there after they saved.
  await page.goto(pageUrl);
  await waitForHydration(page);
  await expect(page.getByRole('treeitem', { name: 'Prices' })).toBeVisible();
  await expect(page.getByRole('treeitem', { name: 'Hero' })).toHaveCount(0);
  await context.close();
});
