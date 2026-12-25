import { expect, test } from '@playwright/test';
import { browserDomain } from '../../scripts/browser-account.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
  waitForHydration,
} from './helpers';
import { pressKeybinding, studioKeys } from './keybindings';

test('an owner adds a domain, follows it until it is live, and removes it', async ({
  page,
  context,
}) => {
  test.setTimeout(120000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await createAccount(
    page,
    `domains-${crypto.randomUUID()}@example.test`,
    'Domain owner',
  );
  const workspace = await createWorkspace(page, 'Domains workspace');
  await createApplication(page, workspace, 'Domains test');
  await placeElement(page, 'Text', 60, 60, 320, 60);
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);

  // A site gets its own domains once it has an address here.
  await pressKeybinding(page, studioKeys.publish);
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog
    .getByLabel('Site address')
    .fill(`domains-${crypto.randomUUID().slice(0, 8)}`);
  const link = dialog.getByRole('link', { name: /^Domains/ });
  await expect(link).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await link.click();
  await expect(dialog).toHaveCount(0);

  const domains = page.getByRole('region', { name: 'Domains' });
  const add = domains.getByRole('button', { name: 'Add domain' });
  await domains.getByLabel('Domain', { exact: true }).fill('localhost');
  await add.click();
  await expect(domains.getByText(/Enter a domain you own/)).toBeVisible();

  const domain = `www.site-${crypto.randomUUID().slice(0, 8)}.com`;
  await domains.getByLabel('Domain', { exact: true }).fill(domain);
  await add.click();
  await expect(domains.getByText('Not connected')).toBeVisible();

  // One record, named the way providers ask for it, and nothing to press.
  const record = domains.getByRole('region', { name: 'CNAME record' });
  await expect(record.getByText('www', { exact: true })).toBeVisible();
  await expect(domains.getByRole('region')).toHaveCount(1);
  await expect(domains.getByRole('status')).toContainText('Looking for');
  await expect(domains.getByRole('button', { name: 'Check now' })).toHaveCount(
    0,
  );
  await record.getByRole('button', { name: 'Copy CNAME value' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^[\da-f]{32}\.domains\.example\.test$/,
  );
  await domains.getByRole('button', { name: /isn’t found/ }).click();
  await expect(
    domains.getByRole('region', { name: 'TXT record' }),
  ).toContainText('_texivora');

  // The scheduled checks take it from here.
  await browserDomain(domain, 'live');
  await page.reload();
  await waitForHydration(page);
  const row = domains.getByRole('button', { name: domain });
  await expect(row).toContainText('Live');
  await expect(record).toHaveCount(0);

  // Unpublishing keeps the domain, but there is no site to open at it.
  await row.click();
  const open = domains.getByRole('link', { name: 'Open site' });
  await expect(open).toHaveAttribute('href', `https://${domain}`);
  await pressKeybinding(page, studioKeys.publish);
  await expect(dialog.getByRole('link', { name: domain })).toBeVisible();
  await dialog.getByRole('link', { name: /^Releases/ }).click();
  await page.getByRole('button', { name: 'Unpublish', exact: true }).click();
  await page.getByRole('button', { name: 'Unpublish site' }).click();
  await page
    .getByRole('heading', { level: 1 })
    .getByRole('link', { name: 'Domains' })
    .click();
  await expect(row).toContainText('Site not published');
  await expect(open).toHaveCount(0);

  await browserDomain(domain, 'failing', Date.now());
  await page.reload();
  await waitForHydration(page);
  await expect(row).toContainText('Record missing');
  await expect(domains.getByText(/Put the record back by/)).toBeVisible();
  await expect(
    domains.getByRole('button', { name: 'Check now' }),
  ).toBeVisible();

  await domains.getByRole('button', { name: 'Remove', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Remove domain' })
    .click();
  await expect(row).toHaveCount(0);
});
