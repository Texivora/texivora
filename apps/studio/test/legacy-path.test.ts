import { expect, test } from 'vite-plus/test';
import { legacyStudioPath } from '../src/lib/legacy-path';

test('legacy Studio paths keep their resource', () => {
  expect(legacyStudioPath()).toBe('/');
  expect(legacyStudioPath('applications/123')).toBe('/applications/123');
});

test.each(['/evil.example', '//evil.example', '\\evil.example', '\t/evil'])(
  'legacy Studio paths stay on the Studio origin for %j',
  (splat) => {
    const url = new URL(legacyStudioPath(splat), 'https://studio.texivora.com');
    expect(url.origin).toBe('https://studio.texivora.com');
  },
);
