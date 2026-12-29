import { definePlugin } from '@texivora/plugin-sdk';
import { studio } from '@texivora/studio-plugin';
import { updates } from '@texivora/updates-plugin';

/** Shows Studio's own version and updates in Studio. */
export const studioUpdates = definePlugin({
  type: 'feature',
  name: 'Updates in Studio',
  author: 'Texivora',
  uses: { studio, updates },
  contributes: ({ studio, updates }) => [
    studio.rail.add({ key: 'update', view: updates.notice() }),
    studio.settingsEnd.add({ key: 'version', view: updates.version() }),
  ],
});
