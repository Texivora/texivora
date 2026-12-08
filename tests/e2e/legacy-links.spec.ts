import { expect, test } from '@playwright/test';
import { studioOrigin as studio } from '../../scripts/browser-config.mjs';

test('old Studio links redirect and cannot leave the Studio origin', async ({
  request,
}) => {
  const cases = {
    '/studio': '/',
    '/studio/applications/abc?panel=sharing': '/applications/abc?panel=sharing',
    '/studio/settings/workspaces': '/settings/workspaces',
  };

  for (const [from, to] of Object.entries(cases)) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    const location = response.headers().location ?? '';
    expect(new URL(location, studio).href).toBe(new URL(to, studio).href);
  }

  for (const path of ['/studio//evil.example', '/studio/%5Cevil.example']) {
    const response = await request.get(path, { maxRedirects: 0 });
    const location = response.headers().location ?? '/';
    expect(new URL(location, studio).origin).toBe(studio);
  }
});
