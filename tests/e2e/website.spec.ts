import { expect, test } from '@playwright/test';
import { browserOrigins } from '../../scripts/browser-config.mjs';

// Studio and the website are built with the first worker's addresses, so their
// links to each other point there. These tests only read pages, so they use
// the first worker's servers whichever worker runs them.
const { studio, website } = browserOrigins();

test('the website is separate from Studio and links to its sign-in', async ({
  page,
}) => {
  await page.goto(website);
  await expect(
    page.getByRole('heading', {
      name: 'Design your site and publish it from one place.',
    }),
  ).toBeVisible();

  await expect(
    page.getByRole('link', { name: 'Sign in', exact: true }),
  ).toHaveCount(2);

  for (const link of await page
    .getByRole('link', { name: 'Sign in', exact: true })
    .all()) {
    await expect(link).toHaveAttribute('href', `${studio}/login`);
  }

  // Sign-up is by invitation, so asking for access is an email.
  const requests = page.getByRole('link', { name: 'Request access' });
  await expect(requests).toHaveCount(3);

  for (const link of await requests.all()) {
    await expect(link).toHaveAttribute(
      'href',
      'mailto:hello@texivora.com?subject=Texivora%20access%20request',
    );
  }

  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole('navigation', { name: 'Account navigation' })
    .getByRole('link', { name: 'Sign in' })
    .click();
  await expect(page).toHaveURL(`${studio}/login`);
  await expect(
    page.getByRole('heading', { name: 'Welcome back.' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Texivora', exact: true }).click();
  await expect(page).toHaveURL(`${website}/`);
});

test('a keyboard goes through what the product does', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.goto(website);
  await page.getByRole('link', { name: 'See how it works' }).press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Pages' })).toBeFocused();
  await page.getByRole('button', { name: 'Theme' }).press('Enter');
  const theme = page.getByRole('radiogroup', { name: 'Theme' });
  await expect(theme).toHaveAttribute('tabindex', '0');
  await theme.focus();
  await expect(theme.getByRole('radio', { name: 'Kiln' })).toBeFocused();
  const midnight = theme.getByRole('radio', { name: 'Midnight' });
  // The radio group moves focus asynchronously while the arrow key is held.
  await page.keyboard.down('ArrowLeft');
  await expect(midnight).toBeFocused();
  await page.keyboard.up('ArrowLeft');
  await expect(midnight).toBeChecked();
});

test('the website has no Studio routes or sessions', async ({ request }) => {
  for (const path of ['/login', '/applications', '/api/auth/get-session']) {
    expect((await request.get(`${website}${path}`)).status()).toBe(404);
  }

  expect((await request.get(website)).headers()['set-cookie']).toBeUndefined();
});
