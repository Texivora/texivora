import { expect, it } from 'vite-plus/test';
import { parseEnvironment } from '../src/server/environment';

it('reports invalid variable names without exposing their values', () => {
  expect(() =>
    parseEnvironment({
      DATABASE_URL: 'private-invalid-value',
      BETTER_AUTH_SECRET: 'secret',
    }),
  ).toThrow(
    'Invalid server configuration: BETTER_AUTH_SECRET, BETTER_AUTH_URL',
  );
  expect(() =>
    parseEnvironment({ BETTER_AUTH_SECRET: 'private-invalid-value' }),
  ).not.toThrow('private-invalid-value');
});

it('restricts sign-up by default outside local development', () => {
  const base = { BETTER_AUTH_SECRET: 'x'.repeat(32) };
  expect(
    parseEnvironment({ ...base, BETTER_AUTH_URL: 'http://localhost:3000' })
      .SIGNUP_MODE,
  ).toBe('open');
  expect(
    parseEnvironment({
      ...base,
      BETTER_AUTH_URL: 'https://studio.example.com',
      AUTH_IP_SOURCE: 'cloudflare',
    }).SIGNUP_MODE,
  ).toBe('invited');
});
