import { Heading } from '@texivora/base-ui-plugin';
import { Button } from '@texivora/button-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { Popover } from '@texivora/popover-ui-plugin';
import { studio } from '@texivora/studio-plugin';

/** What happened while someone was away, or still goes on. */
export const notificationList = defineFeaturePlugin({
  name: 'Notification list',
  about: {
    description: 'The bell at the top, with what agents and Studio did.',
  },
  uses: { studio, button: Button, heading: Heading, popover: Popover },
  components: { bell: {} },
  contributes: ({ studio }, own) => [
    studio.header.add({ key: 'notifications', view: own.bell }),
  ],
});
