import { expect, test } from '@playwright/test';
import {
  createAccount,
  createApplication,
  createWorkspace,
  dismissPublishOffer,
  emailLink,
  placeElement,
  projectResource,
  waitForHydration,
} from './helpers';

test('a client changes what a page says, and nothing else of it', async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const suffix = crypto.randomUUID().slice(0, 8);
  const email = `client-${suffix}@example.test`;
  await createAccount(page, `content-owner-${suffix}@example.test`, 'Owner');
  const workspaceUrl = await createWorkspace(page, `Content ${suffix}`);
  const pageUrl = await createApplication(page, workspaceUrl, 'Bakery');
  const inspector = page.getByRole('complementary', {
    name: 'Element inspector',
    exact: true,
  });
  await placeElement(page, 'Text', 60, 60);
  await inspector.getByLabel('Layer name').fill('Opening hours');
  await inspector.getByLabel('Layer name').press('Tab');
  await page.getByRole('button', { name: 'Save page', exact: true }).click();
  await dismissPublishOffer(page);

  await page.goto(`${pageUrl.split('/apps/')[0]}?panel=sharing`);
  await waitForHydration(page);
  await page.getByLabel('Invite by email').fill(email);
  await page.getByRole('combobox', { name: 'Invitation role' }).click();
  await page.getByRole('option', { name: /^Editor/ }).click();
  await page.getByRole('button', { name: 'Send invitation' }).click();
  const link = await emailLink(
    page,
    email,
    'An application has been shared with you',
  );

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const client = await context.newPage();
  await createAccount(client, email, 'Client');
  await client.goto(link);
  await waitForHydration(client);
  await client.getByRole('button', { name: 'Accept invitation' }).click();

  // The project opens where there is something for them to do.
  const hours = client.getByRole('textbox', { name: 'Opening hours' });
  const shown = client.frameLocator('iframe[title^="Preview of"]');
  await hours.fill('Open from 7');
  await expect(shown.getByText('Open from 7')).toBeVisible();

  // What is not saved is still there after they looked at something else.
  await (await projectResource(client, 'Assets')).click();
  await expect(hours).toBeHidden();
  // The menu goes away with an animation, and opens again only after that.
  await expect(
    client.getByRole('dialog', { name: 'Project resources' }),
  ).toHaveCount(0);
  await (await projectResource(client, 'Content')).click();
  await expect(hours).toHaveValue('Open from 7');
  const save = client.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await expect(save).toBeDisabled();
  await client.reload();
  await expect(hours).toHaveValue('Open from 7');

  await client.goto(pageUrl);
  await expect(hours).toBeVisible();
  await context.close();
});
