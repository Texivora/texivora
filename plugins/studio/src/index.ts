import { definePlugin, placeholder, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const drawn = z.strictObject({ view: view() });

/** Studio's layout: where plugins can show something in it. */
export const studio = definePlugin({
  type: 'feature',
  name: 'Studio',
  author: 'Texivora',
  offers: {
    /** Above the account, and as wide as an icon button. */
    rail: placeholder({ label: 'Bar on the left', accepts: drawn }),
    settingsEnd: placeholder({ label: 'Below the settings', accepts: drawn }),
  },
});
