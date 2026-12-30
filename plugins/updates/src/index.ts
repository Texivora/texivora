import { core } from '@texivora/core-plugin';
import { component, definePlugin } from '@texivora/plugin-sdk';

/**
 * Says which version of an app is running, and updates it. It works in every
 * app, because the core of each one knows its own versions.
 */
export const updates = definePlugin({
  type: 'feature',
  name: 'Updates',
  author: 'Texivora',
  about: {
    description:
      'Shows which version is running, checks for a newer one and updates to it.',
  },
  uses: { core },
  offers: {
    /** The running version, with a button that checks for a newer one. */
    version: component(),
    /** A button that is only there once there is a newer version. */
    notice: component(),
  },
});
