import { createDefinePlugin } from '@texivora/plugin-sdk-react';
import { defaults } from './defaults';

/** The same, of which a `ui` plugin is a React component as well. */
export const definePlugin = createDefinePlugin(defaults);
