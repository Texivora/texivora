import { core, notice } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Shows people what happened, in a corner that covers nothing they need. */
export const notifications = defineFeaturePlugin({
  name: 'Notifications',
  about: {
    description: 'The notices that say what happened, in a corner.',
  },
  uses: { core },
  components: {
    notices: {
      props: {
        notices: z.array(notice),
        content: view({ id: z.string() }),
      },
    },
  },
  contributes: ({ core }, own) => [
    core.notices.add({ key: 'notices', view: own.notices }),
  ],
});
