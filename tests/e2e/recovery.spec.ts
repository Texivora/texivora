import { expect, type Page, test } from '@playwright/test';
import { createAccount, waitForHydration } from './helpers';

/** Makes the plugin that draws Studio's name on the home screen fail. */
async function breakBranding(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, { brandingFails: true });
  });
  await page.route('**/assets/studio-plugins-*.js', async (route) => {
    const response = await route.fetch();
    const code = await response.text();

    await route.fulfill({
      response,
      body: code.replace(
        /(["`'])Texivora Studio\1/,
        '(()=>{if(window.brandingFails)throw new Error("The name is missing");return "Texivora Studio"})()',
      ),
    });
  });
}

test('a plugin that keeps failing is turned off, says why, and can be reinstalled', async ({
  page,
}) => {
  await createAccount(
    page,
    `recovery-${crypto.randomUUID()}@example.test`,
    'Recovery owner',
  );
  await breakBranding(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);

  const why = 'Branding › title failed while drawing: The name is missing';
  const name = page.getByRole('heading', { name: 'Texivora Studio' });
  await expect(page.getByText('Branding was turned off')).toBeVisible();
  await expect(page.getByText('Failed 4 times')).toBeVisible();
  // The error is for whoever looks for it.
  await expect(page.getByText(why)).toHaveCount(0);
  await page.getByRole('button', { name: 'Technical details' }).click();
  await expect(page.getByText(why)).toBeVisible();
  await expect(name).toHaveCount(0);
  // The rest of the screen is still there.
  await expect(page.getByText('New project', { exact: true })).toBeVisible();

  // It stays off, and the recovery page says the same.
  await page.goto('/recovery', { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('heading', { name: 'Branding was turned off' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reinstall Branding' }).click();
  await expect(
    page.getByRole('heading', { name: 'Studio found no problem' }),
  ).toBeVisible();

  // Once it works again, it is back.
  await page.unrouteAll();
  await page.getByRole('link', { name: 'Open Studio' }).click();
  await expect(name).toBeVisible();
});

test('Studio without its layout still shows the page and brings the layout back', async ({
  page,
}) => {
  await createAccount(
    page,
    `layout-${crypto.randomUUID()}@example.test`,
    'Layout owner',
  );
  const tab = page.getByRole('tab', { name: 'Projects', exact: true });
  await page.goto('/recovery', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('button', { name: 'Is something else broken?' }).click();
  await page.getByRole('button', { name: 'Turn off Studio layout' }).click();
  await page.goto('/projects', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Studio layout was turned off')).toBeVisible();
  await expect(tab).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Your next project starts here' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Turn on', exact: true }).click();
  await expect(tab).toBeVisible();
});
