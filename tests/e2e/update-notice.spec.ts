import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('the version endpoint reports this version and is never cached', async ({
  request,
}) => {
  const manifest = JSON.parse(
    await readFile('apps/studio/package.json', 'utf8'),
  );
  const response = await request.get('/api/version');

  expect(await response.json()).toEqual({ version: manifest.version });
  expect(response.headers()['cache-control']).toBe('no-store');

  // With the running version, it lists the release notes since then.
  const since = await request.get('/api/version?since=0.0.1');
  expect(await since.json()).toMatchObject({
    version: manifest.version,
    notes: expect.any(Array),
    earlier: expect.any(Number),
  });
  const invalid = await request.get('/api/version?since=latest');
  expect(await invalid.json()).toEqual({ version: manifest.version });
});
