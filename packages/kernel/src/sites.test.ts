import { expect, it } from 'vite-plus/test';
import { pageAddress, parseSiteLabel, siteSlug } from './sites';

it('keeps serving a site that had an address before it was reserved', () => {
  expect(siteSlug.safeParse('domains').success).toBe(false);
  expect(parseSiteLabel('domains')?.slug).toBe('domains');
  expect(parseSiteLabel('domains-v2')?.release).toEqual({
    slug: 'domains',
    releaseNumber: 2,
  });
});

it('takes an address of several parts, and nothing a site cannot serve', () => {
  expect(pageAddress.parse(' /work/notes/ ')).toBe('work/notes');
  expect(pageAddress.parse('a/b/c/d/e')).toBe('a/b/c/d/e');

  for (const address of [
    '',
    '/',
    'a//b',
    'a/../b',
    '_site/images',
    'posts/:slug',
    'a/b/c/d/e/f',
  ]) {
    expect(pageAddress.safeParse(address).success, address).toBe(false);
  }
});
