import { expect, test } from '@playwright/test';
import { studioOrigin } from '../../scripts/browser-config.mjs';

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
