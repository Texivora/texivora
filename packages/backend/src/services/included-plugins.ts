import type { IconDrawing } from '@texivora/kernel';
import type { LoadedPlugin, Plugin } from '@texivora/plugin-sdk';

/** One version of a plugin that comes with Texivora. */
export type IncludedPlugin = {
  id: string;
  /** Projects keep the version that they installed. */
  version: string;
  plugin: Plugin & Pick<LoadedPlugin, 'describe'>;
  /** What the icons that it names draw. */
  icons: Record<string, IconDrawing>;
};

/**
 * The plugins that come with Texivora, which any project can install. Each one
 * lists its versions in `plugins/<name>/src/releases.ts`, newest first, so
 * adding a plugin changes nothing here.
 */
export const includedPlugins = Object.values(
  import.meta.glob<readonly IncludedPlugin[]>(
    '../../../../plugins/*/src/releases.ts',
    { eager: true, import: 'releases' },
  ),
).flat();

/** The newest version of each, for projects that install it now. */
export const newestIncluded = includedPlugins.filter(
  ({ id }, index) =>
    includedPlugins.findIndex((plugin) => plugin.id === id) === index,
);
