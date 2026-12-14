import { expect, test } from '@playwright/test';
import { browserOrigins } from '../../scripts/browser-config.mjs';

// Studio and the website are built with the first worker's addresses, so their
// links to each other point there. These tests only read pages, so they use
// the first worker's servers whichever worker runs them.
const { studio, website } = browserOrigins();

test('the website serves its browser favicon as an icon asset @polish', async ({
  request,
}) => {
  const response = await request.get(`${website}/`);
  expect(await response.text()).toContain('href="/favicon.ico"');
  const icon = await request.get(`${website}/favicon.ico`);
  expect(icon.status()).toBe(200);
  expect(icon.headers()['content-type']).toMatch(
    /image\/(?:x-icon|vnd\.microsoft\.icon)/,
  );
  const bytes = await icon.body();
  expect(bytes.subarray(0, 6)).toEqual(Buffer.from([0, 0, 1, 0, 1, 0]));
  expect(bytes.readUInt32LE(14)).toBe(bytes.length - 22);
  expect(bytes.subarray(22, 30)).toEqual(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  );
});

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

  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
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

test('both sites show the Texivora icon @polish', async ({ page }) => {
  for (const url of [website, `${studio}/login`]) {
    await page.goto(url);
    const icons = page.locator(
      'link[rel="icon"], link[rel="apple-touch-icon"]',
    );
    await expect(icons).toHaveCount(url === website ? 4 : 3);

    for (const icon of await icons.all()) {
      const href = (await icon.getAttribute('href')) ?? '';
      const response = await page.request.get(new URL(href, url).href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('image/');
    }
  }
});
