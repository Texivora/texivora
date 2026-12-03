import { expect, test } from '@playwright/test';

const website = 'http://localhost:3001';
const studio = 'http://localhost:3000';

test('the website is separate from Studio and links to its sign-in', async ({
  page,
}) => {
  await page.goto(website);
  await expect(
    page.getByRole('heading', {
      name: 'Your applications. One connected workspace.',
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

  await page.screenshot({ path: 'test-results/landing.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/landing-mobile.png',
    fullPage: true,
  });
  await page
    .getByRole('navigation', { name: 'Account navigation' })
    .getByRole('link', { name: 'Open Studio' })
    .click();
  await expect(page).toHaveURL(`${studio}/login`);
  await expect(
    page.getByRole('heading', { name: 'Welcome back.' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Texivora', exact: true }).click();
  await expect(page).toHaveURL(`${website}/`);
});

test('the website has no Studio routes or sessions', async ({ request }) => {
  for (const path of ['/login', '/applications', '/api/auth/get-session']) {
    expect((await request.get(`${website}${path}`)).status()).toBe(404);
  }

  expect((await request.get(website)).headers()['set-cookie']).toBeUndefined();
});

test('both sites show the Texivora icon', async ({ page }) => {
  for (const url of [website, `${studio}/login`]) {
    await page.goto(url);
    const icons = page.locator(
      'link[rel="icon"], link[rel="apple-touch-icon"]',
    );
    await expect(icons).toHaveCount(3);

    for (const icon of await icons.all()) {
      const href = (await icon.getAttribute('href')) ?? '';
      const response = await page.request.get(new URL(href, url).href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('image/');
    }
  }
});
