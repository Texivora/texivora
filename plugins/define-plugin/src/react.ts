import { createDefinePlugin } from '@texivora/plugin-sdk-react';
import { defaults } from './defaults';

/** A plugin that others draw with, which is a React component as well. */
export const defineUiPlugin = createDefinePlugin(defaults).extend({
  type: 'ui',
});
