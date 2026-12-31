import { defineFeaturePlugin } from '@texivora/define-plugin';
import { studio } from '@texivora/studio-plugin';
import { updates } from '@texivora/updates-plugin';

/** Shows Studio's own version and updates in Studio. */
export const studioUpdates = defineFeaturePlugin({
  name: 'Updates in Studio',
  about: {
    description: 'Says in Studio that there is a new version.',
  },
  uses: { studio, updates },
  contributes: ({ studio, updates }) => [
    studio.rail.add({ key: 'update', view: updates.notice() }),
    studio.settingsEnd.add({ key: 'version', view: updates.version() }),
  ],
});
