import { nextRelease, releaseSchema } from '@texivora/plugin-sdk-release';
import { z } from 'zod';
import { elementAction, elementActionsOf } from './element-actions';
import type { IncludedPlugin } from './included-plugins';

/** One version of a plugin, with what projects that installed it keep. */
export const includedRelease = releaseSchema.extend({
  elementActions: z.array(elementAction),
});

export type IncludedRelease = z.infer<typeof includedRelease>;

/**
 * The versions of a plugin, newest first. `released` are those that `main` has,
 * so that a plugin gets one new version however many commits change it. Without
 * them, the older ones in `written` stay.
 */
export function releasesAfter(
  { plugin, icons }: Pick<IncludedPlugin, 'plugin' | 'icons'>,
  {
    released,
    written = [],
    hasNewCode,
  }: {
    released?: readonly IncludedRelease[] | undefined;
    written?: readonly IncludedRelease[] | undefined;
    hasNewCode: boolean;
  },
): readonly IncludedRelease[] {
  const last = released?.[0];
  const { release } = nextRelease(plugin, last, {
    atLeast: hasNewCode ? 'patch' : undefined,
  });

  if (released && release === last) {
    return released;
  }

  return [
    { ...release, elementActions: elementActionsOf(plugin, icons) },
    ...(released ?? written).filter(
      ({ version }) => version !== release.version,
    ),
  ];
}
