import { featuresIn } from '@texivora/core-plugin/features';

/** Every feature that comes with Texivora. Adding one changes nothing here. */
export const includedFeatures = featuresIn(
  import.meta.glob<Record<string, unknown>>(
    '../../../../plugins/*/src/index.ts',
    { eager: true },
  ),
);
