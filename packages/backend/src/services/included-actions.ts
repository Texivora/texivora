import { actionsOf } from '@texivora/core-plugin/features';
import { includedFeatures } from './included-features';

/**
 * Everything that people can do, from the plugins that come with Texivora. A
 * plugin that adds something changes nothing here, and neither does one that
 * decides who can do it.
 */
export const includedActions = includedFeatures.flatMap(actionsOf);
