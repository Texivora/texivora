import { contributionsTo, type FeaturePlugin } from '@texivora/plugin-sdk';
import type { z } from 'zod';
import { core, type personAction } from './index';

type PersonAction = z.infer<typeof personAction>;

function isFeature(value: unknown): value is FeaturePlugin {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'feature'
  );
}

/**
 * The features among what the files of plugins export, by the path of each
 * file, such as `../plugins/notes/src/index.ts`.
 */
export function featuresIn(files: Record<string, Record<string, unknown>>) {
  return Object.entries(files).flatMap(([path, exported]) =>
    Object.values(exported)
      .filter(isFeature)
      .map((plugin) => ({ plugin, path, folder: path.split('/').at(-3)! })),
  );
}

/** Whether a plugin decides what people can do. */
export function decidesAccess(plugin: FeaturePlugin) {
  return contributionsTo(plugin, core, 'checkpoint').length > 0;
}

/** Whether a plugin gives agents tools, which run as whoever's agent it is. */
export function givesTools(plugin: FeaturePlugin) {
  return contributionsTo(plugin, core, 'agentTools').length > 0;
}

/** Every query and action of a plugin, as the name that the core asks about. */
export function actionsOf({
  plugin,
  folder,
}: {
  plugin: FeaturePlugin;
  folder: string;
}) {
  return Object.entries({ ...plugin.queries, ...plugin.actions }).map(
    ([key, { label, internal = false, browser = false }]) => ({
      name: `${folder}.${key}`,
      label,
      plugin: plugin.name,
      // Someone's own browser does the last kind, so there is nothing to allow.
      isInternal: internal || browser,
    }),
  );
}

/**
 * What can be allowed to people: all but what a plugin keeps to itself, what
 * the core answers for everyone, the rules themselves, and changing what the
 * agents of others do.
 */
export function personActions(
  features: ReturnType<typeof featuresIn>,
): PersonAction[] {
  return features
    .filter(({ plugin }) => plugin !== core && !decidesAccess(plugin))
    .flatMap(({ plugin, folder }) =>
      actionsOf({
        plugin: givesTools(plugin) ? { ...plugin, actions: {} } : plugin,
        folder,
      }),
    )
    .filter(({ isInternal }) => !isInternal)
    .map(({ isInternal: _, ...action }) => action);
}
