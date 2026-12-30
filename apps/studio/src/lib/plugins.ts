import { featuresIn, personActions } from '@texivora/core-plugin/features';
import { ownerActions } from '@texivora/kernel';
import { type FeaturePlugin, isSamePlugin } from '@texivora/plugin-sdk';
import type { DefinedViews, HostedPlugin } from '@texivora/plugin-sdk-react';
import { lazy } from 'react';

const features = featuresIn(
  import.meta.glob<Record<string, unknown>>(
    '../../../../plugins/*/src/index.ts',
    { eager: true },
  ),
);
const views = import.meta.glob<DefinedViews>(
  '../../../../plugins/*/src/views.tsx',
  { import: 'views' },
);

/**
 * The features that come with Texivora, for Studio to draw. A plugin has its
 * definition in `src/index.ts` and what draws it in `src/views.tsx`, so adding
 * one changes nothing here. The views load when one is first drawn.
 */
export const includedFeatures: readonly HostedPlugin[] = features.map(
  ({ plugin, path }) => {
    const load = views[path.replace(/index\.ts$/, 'views.tsx')];

    return {
      plugin,
      ...(load && {
        View: lazy(async () => ({ default: (await load()).View })),
      }),
    };
  },
);

/** What the server calls a plugin that every workspace has. */
export function builtInId(plugin: FeaturePlugin) {
  return features.find((feature) => isSamePlugin(feature.plugin, plugin))
    ?.folder;
}

/** What the owner of a workspace can let others do. */
export const grantableActions = personActions(features).filter(
  ({ name }) => !ownerActions.some((action) => action === name),
);
