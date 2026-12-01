import { expect, it } from 'vite-plus/test';
import { parseEnvironment } from '../src/server/environment';

it('reports invalid variable names without exposing their values', () => {
  expect(() =>
    parseEnvironment({
      DATABASE_URL: 'private-invalid-value',
      BETTER_AUTH_SECRET: 'secret',
    }),
  ).toThrow(
    'Invalid server configuration: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL',
  );
  expect(() =>
    parseEnvironment({ DATABASE_URL: 'private-invalid-value' }),
  ).not.toThrow('private-invalid-value');
});
