import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';
import { emailLink, signUpWithForm, waitForHydration } from './helpers';

// First in this file: the rate limit test below spends the shared local
// allowance for reset requests.
test('a forgotten password is reset through an emailed one-time link', async ({
  page,
}) => {
  test.setTimeout(90000);
  const email = `reset-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = 'A-new-local-password-456!';
  await signUpWithForm(page, email, 'Reset tester');

  await page.context().clearCookies();
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  // The address changes first, and sign-in has an email field too.
  await expect(
    page.getByRole('heading', { name: 'Reset your password.' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await waitForHydration(page);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await expect(page.getByRole('status')).toContainText(
    `If an account uses ${email}`,
  );

  // A second browser stays signed in, to check that the reset ends it.
  const other = await page.context().browser()!.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto('/login', { waitUntil: 'domcontentloaded' });
  await waitForHydration(otherPage);
  await otherPage.getByLabel('Email address').fill(email);
  await otherPage.getByLabel('Password').fill('Local-test-password-123!');
  await otherPage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(otherPage).not.toHaveURL(/\/login/);

  const link = await emailLink(page, email, 'Reset your Texivora password');
  await page.goto(link, { waitUntil: 'domcontentloaded' });
  // The token leaves the address as soon as the page has it.
  await expect(page).toHaveURL(/\/reset-password$/);
  await waitForHydration(page);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm new password').fill('Something-else-789!');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('The passwords don’t match.')).toBeVisible();
  await page.getByLabel('Confirm new password').fill(password);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your password is changed',
  );

  await otherPage.goto('/projects', { waitUntil: 'domcontentloaded' });
  await expect(otherPage).toHaveURL(/\/login/);
  await other.close();

  // The link works once. Its token never reaches the server on load, so a
  // used link is turned down when the form is sent. Leaving the page first
  // makes the link load it afresh rather than change only its fragment.
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.goto(link, { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByLabel('New password', { exact: true }).fill(`${password}x`);
  await page.getByLabel('Confirm new password').fill(`${password}x`);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'This link has expired or was already used.',
  );

  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await waitForHydration(page);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Texivora Studio', exact: true }),
  ).toBeVisible({ timeout: 20000 });
});

test('auth rejects foreign origins and retains rate limits across forged client addresses', async ({
  request,
}) => {
  const denied = await request.post('/api/auth/sign-in/email', {
    headers: { origin: 'https://attacker.example.test' },
    data: {
      email: 'nobody@example.test',
      password: 'Local-test-password-123!',
    },
  });
  expect(denied.status()).toBe(403);
  let limited = false;

  for (let index = 0; index < 5; index += 1) {
    const response = await request.post('/api/auth/request-password-reset', {
      headers: {
        origin: studioOrigin,
        'x-forwarded-for': `198.51.100.${index + 1}`,
        'cf-connecting-ip': `198.51.100.${index + 1}`,
        'x-texivora-client-ip': `198.51.100.${index + 1}`,
      },
      data: { email: 'nobody@example.test' },
    });
    expect(response.headers()['cache-control']).toBe('private, no-store');
    expect(response.headers()['x-execution-id']).toBeTruthy();

    if (response.status() === 429) {
      expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0);
      limited = true;
      break;
    }
  }

  expect(limited).toBe(true);
});
