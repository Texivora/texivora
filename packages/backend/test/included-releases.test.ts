import { definePlugin } from '@texivora/plugin-sdk';
import { expect, it } from 'vite-plus/test';
import {
  type IncludedRelease,
  releasesAfter,
} from '../src/services/included-releases';

function included(label?: string) {
  return {
    icons: {},
    plugin: definePlugin({
      type: 'feature',
      name: 'Lists',
      author: 'Texivora',
      ...(label && { actions: { add: { label } } }),
    }),
  };
}

function versions(releases: readonly IncludedRelease[]) {
  return releases.map(({ version }) => version);
}

it('gives a plugin one new version for all that a branch changes', () => {
  const released = releasesAfter(included(), { hasNewCode: true });
  const fixed = releasesAfter(included(), { released, hasNewCode: true });
  const extended = releasesAfter(included('Add'), {
    released,
    written: fixed,
    hasNewCode: true,
  });

  expect(versions(released)).toEqual(['1.0.0']);
  expect(versions(fixed)).toEqual(['1.0.1', '1.0.0']);
  expect(versions(extended)).toEqual(['1.1.0', '1.0.0']);
  expect(releasesAfter(included(), { released, hasNewCode: false })).toBe(
    released,
  );
});

it('keeps the older versions of a plugin that main does not have yet', () => {
  const written = releasesAfter(included(), { hasNewCode: true }).map(
    (release) => ({ ...release, version: '0.1.0' }),
  );

  expect(
    versions(releasesAfter(included(), { written, hasNewCode: true })),
  ).toEqual(['1.0.0', '0.1.0']);
});
