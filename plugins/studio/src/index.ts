import { iconName } from '@texivora/base-ui-plugin';
import { definePlugin, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const drawn = z.strictObject({ view: view() });

/** Studio's layout: where plugins can show something in it. */
export const studio = definePlugin({
  type: 'feature',
  name: 'Studio',
  author: 'Texivora',
  placeholders: {
    /**
     * The top of the bar on the left. Only an icon that leads somewhere, so
     * that nothing breaks the bar.
     */
    navigation: {
      label: 'Screens of Studio',
      accepts: z.strictObject({
        label: z.string().trim().min(1).max(30),
        icon: iconName,
        href: z.string().regex(/^\/[a-z-]+$/),
      }),
    },
    /** Above the account, and as wide as an icon button. */
    rail: { label: 'Bar on the left', accepts: drawn },
    settingsEnd: { label: 'Below the settings', accepts: drawn },
  },
});
