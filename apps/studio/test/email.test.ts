import { expect, it, vi } from 'vite-plus/test';
import { createMailer } from '../src/server/email';
import { parseEnvironment } from '../src/server/environment';

const base = {
  DATABASE_URL: 'postgresql://localhost/platform',
  BETTER_AUTH_SECRET: 'local-test-secret-with-at-least-32-characters',
  BETTER_AUTH_URL: 'http://localhost:3000',
};

it('disables delivery without configuration and never calls an available binding', async () => {
  const send = vi.fn();
  const config = parseEnvironment({
    ...base,
    EMAIL: { send },
    EMAIL_FROM: 'hello@example.test',
  });

  expect(config.EMAIL_DELIVERY).toBe('disabled');
  await expect(
    createMailer(config)('client@example.test', 'Invitation', 'Private token'),
  ).rejects.toThrow('not configured');
  expect(send).not.toHaveBeenCalled();
});

it('requires a sender and binding before enabling Cloudflare delivery', () => {
  expect(() =>
    parseEnvironment({ ...base, EMAIL_DELIVERY: 'cloudflare' }),
  ).toThrow('EMAIL_FROM, EMAIL');
  expect(() =>
    parseEnvironment({ ...base, EMAIL_DELIVERY: 'mailpit' }),
  ).toThrow('MAILPIT_URL');
});

it('sends the invitation through the explicitly enabled binding', async () => {
  const send = vi.fn().mockResolvedValue({ messageId: 'test-id' });
  const config = parseEnvironment({
    ...base,
    EMAIL_DELIVERY: 'cloudflare',
    EMAIL_FROM: 'hello@example.test',
    EMAIL: { send },
  });

  await createMailer(config)(
    'client@example.test',
    'Invitation',
    'Invitation body',
  );
  expect(send).toHaveBeenCalledExactlyOnceWith({
    from: { email: 'hello@example.test', name: 'Texivora' },
    to: 'client@example.test',
    subject: 'Invitation',
    text: 'Invitation body',
  });
});

it('redacts provider errors and never silently falls back to another transport', async () => {
  const send = vi.fn().mockRejectedValue(new Error('private provider payload'));
  const config = parseEnvironment({
    ...base,
    EMAIL_DELIVERY: 'cloudflare',
    EMAIL_FROM: 'hello@example.test',
    EMAIL: { send },
    MAILPIT_URL: 'http://localhost:8025',
  });

  await expect(
    createMailer(config)('client@example.test', 'Invitation', 'Private token'),
  ).rejects.toThrow('Email delivery failed. Please try again.');
  expect(send).toHaveBeenCalledTimes(1);
});

it('preserves the local inbox configuration and honors an explicit disabled setting', () => {
  expect(
    parseEnvironment({ ...base, MAILPIT_URL: 'http://localhost:8025' })
      .EMAIL_DELIVERY,
  ).toBe('mailpit');
  expect(
    parseEnvironment({
      ...base,
      MAILPIT_URL: 'http://localhost:8025',
      EMAIL_DELIVERY: 'disabled',
    }).EMAIL_DELIVERY,
  ).toBe('disabled');
  expect(() =>
    parseEnvironment({ ...base, MAILPIT_URL: 'https://external.example.test' }),
  ).toThrow('MAILPIT_URL');
});
