import type { FeaturePlugin } from '@texivora/plugin-sdk';
import type { DefinedViews, HostedPlugin } from '@texivora/plugin-sdk-react';
import { lazy } from 'react';

const definitions = import.meta.glob<Record<string, unknown>>(
  '../../../../plugins/*/src/index.ts',
  { eager: true },
);
const views = import.meta.glob<DefinedViews>(
  '../../../../plugins/*/src/views.tsx',
  { import: 'views' },
);

function isFeature(value: unknown): value is FeaturePlugin {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'feature'
  );
}

/**
 * The features that come with Texivora, for Studio to draw. A plugin has its
 * definition in `src/index.ts` and what draws it in `src/views.tsx`, so adding
 * one changes nothing here. The views load when one is first drawn.
 */
export const includedFeatures: readonly HostedPlugin[] = Object.entries(
  definitions,
).flatMap(([path, exported]) => {
  const load = views[path.replace(/index\.ts$/, 'views.tsx')];

  return Object.values(exported)
    .filter(isFeature)
    .map((plugin) => ({
      plugin,
      ...(load && {
        View: lazy(async () => ({ default: (await load()).View })),
      }),
    }));
});
