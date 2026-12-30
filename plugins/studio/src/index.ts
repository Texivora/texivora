import { definePlugin, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const drawn = z.strictObject({ view: view() });

/** Studio's layout: where plugins can show something in it. */
export const studio = definePlugin({
  type: 'feature',
  name: 'Studio',
  author: 'Texivora',
  placeholders: {
    /** Above the account, and as wide as an icon button. */
    rail: { label: 'Bar on the left', accepts: drawn },
    settingsEnd: { label: 'Below the settings', accepts: drawn },
  },
});
