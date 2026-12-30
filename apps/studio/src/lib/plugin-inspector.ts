import { createPluginInspector } from '@texivora/plugin-sdk-devtools';

/** Follows the plugins on the page for the devtools, during development. */
export const pluginInspector = import.meta.env.DEV
  ? createPluginInspector()
  : undefined;
