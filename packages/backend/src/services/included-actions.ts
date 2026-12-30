import { actionsOf, featuresIn } from '@texivora/core-plugin/features';

/**
 * Everything that people can do, from the plugins that come with Texivora. A
 * plugin that adds something changes nothing here, and neither does one that
 * decides who can do it.
 */
export const includedActions = featuresIn(
  import.meta.glob<Record<string, unknown>>(
    '../../../../plugins/*/src/index.ts',
    { eager: true },
  ),
).flatMap(actionsOf);
