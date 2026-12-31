import { createDefinePlugin } from '@texivora/plugin-sdk';
import { defaults } from './defaults';

/** What the plugins that we make are defined with, whatever their type. */
const definePlugin = createDefinePlugin(defaults);

/** A plugin that does something. */
export const defineFeaturePlugin = definePlugin.extend({
  type: 'feature',
});

/** A plugin that others draw with. */
export const defineUiPlugin = definePlugin.extend({ type: 'ui' });
