import { createDefinePlugin } from '@texivora/plugin-sdk';
import { defaults } from './defaults';

/** The `definePlugin` of the SDK, for the plugins that we make. */
export const definePlugin = createDefinePlugin(defaults);
