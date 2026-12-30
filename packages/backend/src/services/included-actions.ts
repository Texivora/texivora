import type { FeaturePlugin } from '@texivora/plugin-sdk';

/** Something that a person can or can't do. */
export type IncludedAction = {
  /** The plugin's folder and its own name for it, such as `notes.create`. */
  name: string;
  /** What to call it, such as `Write notes`. */
  label: string;
  kind: 'query' | 'action';
  /** The name of the plugin that it belongs to. */
  plugin: string;
};

function isFeature(value: unknown): value is FeaturePlugin {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'feature'
  );
}

/** Every query and action of a plugin, whether others can use it or not. */
function actionsOf(folder: string, plugin: FeaturePlugin): IncludedAction[] {
  return Object.entries({
    ...plugin.offers,
    ...plugin.queries,
    ...plugin.actions,
  }).flatMap(([key, offer]) =>
    offer.kind === 'query' || offer.kind === 'action'
      ? [
          {
            name: `${folder}.${key}`,
            label: offer.label,
            kind: offer.kind,
            plugin: plugin.name,
          },
        ]
      : [],
  );
}

/**
 * Everything that people can do, from the plugins that come with Texivora. A
 * plugin that adds something changes nothing here, and neither does one that
 * decides who can do it.
 */
export const includedActions = Object.entries(
  import.meta.glob<Record<string, unknown>>(
    '../../../../plugins/*/src/index.ts',
    {
      eager: true,
    },
  ),
).flatMap(([path, exported]) =>
  Object.values(exported)
    .filter(isFeature)
    .flatMap((plugin) => actionsOf(path.split('/').at(-3)!, plugin)),
);
