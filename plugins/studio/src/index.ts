import { iconName } from '@texivora/base-ui-plugin';
import { definePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const drawn = z.strictObject({ view: view() });

/** Studio's layout: where plugins can show something in it. */
export const studio = definePlugin({
  type: 'feature',
  name: 'Studio',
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
    /**
     * Each has its key as its address in the settings, and a link beside them
     * by its label.
     */
    settingsPages: {
      label: 'Pages of the settings',
      accepts: z.strictObject({
        label: z.string().trim().min(1).max(30),
        description: z.string().trim().min(1).max(100),
        icon: iconName,
        view: view(),
      }),
    },
    settingsEnd: { label: 'Below the settings', accepts: drawn },
  },
});
