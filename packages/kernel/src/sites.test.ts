import { expect, it } from 'vite-plus/test';
import { parseSiteLabel, siteSlug } from './sites';

it('keeps serving a site that had an address before it was reserved', () => {
  expect(siteSlug.safeParse('domains').success).toBe(false);
  expect(parseSiteLabel('domains')?.slug).toBe('domains');
  expect(parseSiteLabel('domains-v2')?.release).toEqual({
    slug: 'domains',
    releaseNumber: 2,
  });
});
