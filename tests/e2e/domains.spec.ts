import { expect, test } from '@playwright/test';
import { browserDomain } from '../../scripts/browser-account.mjs';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  placeElement,
} from './helpers';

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

  // A site gets its own domain once it has an address here.
  await page.keyboard.press('Control+Alt+p');
  const dialog = page.getByRole('dialog', { name: 'Publish' });
  await dialog
    .getByLabel('Site address')
    .fill(`domains-${crypto.randomUUID().slice(0, 8)}`);
  const domains = dialog.getByRole('region', { name: 'Domains' });
  await expect(domains).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();

  const add = domains.getByRole('button', { name: 'Add domain' });
  await domains.getByLabel('Domain', { exact: true }).fill('localhost');
  await add.click();
  await expect(domains.getByText(/Enter a domain you own/)).toBeVisible();

  const domain = `www.site-${crypto.randomUUID().slice(0, 8)}.com`;
  await domains.getByLabel('Domain', { exact: true }).fill(domain);
  await add.click();
  await expect(domains.getByText('Not connected')).toBeVisible();

  const text = domains.getByRole('region', { name: 'TXT record' });
  await expect(text).toContainText('Not checked yet');
  await expect(text).toContainText(domain.replace('www.', '_texivora.'));
  await expect(
    domains.getByRole('region', { name: 'CNAME record' }),
  ).toContainText('domains.example.test');
  await text.getByRole('button', { name: 'Copy TXT value' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^texivora-verify=[\da-f]{32}$/,
  );

  // Nobody has this domain, so its record is not there.
  await domains.getByRole('button', { name: 'Check now' }).click();
  await expect(domains.getByRole('status')).toContainText('The TXT record', {
    timeout: 15000,
  });
  await expect(domains.getByText('Not connected')).toBeVisible();

  // The scheduled checks take it from here.
  await browserDomain(domain, 'live');
  await page.reload();
  const row = domains.getByRole('button', { name: domain });
  await expect(row).toContainText('Live');
  await expect(text).toHaveCount(0);

  // Unpublishing keeps the domain, but there is no site to open at it.
  await row.click();
  const open = domains.getByRole('link', { name: 'Open site' });
  await expect(open).toHaveAttribute('href', `https://${domain}`);
  await dialog.getByRole('button', { name: 'Unpublish', exact: true }).click();
  await expect(row).toContainText('Site not published');
  await expect(open).toHaveCount(0);

  await browserDomain(domain, 'failing', Date.now());
  await page.reload();
  await expect(row).toContainText('Record missing');
  await expect(domains.getByText(/Put the TXT record back by/)).toBeVisible();

  await domains.getByRole('button', { name: 'Remove', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Remove domain' })
    .click();
  await expect(row).toHaveCount(0);
});
