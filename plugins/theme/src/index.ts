import { definePlugin } from '@texivora/define-plugin';
import { view } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** How a site looks, for other plugins to build on. */
export const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  actions: {
    edit: { label: 'Change the theme' },
  },
  placeholders: {
    /** Below the text styles, for what else decides how a site looks. */
    sections: {
      label: 'Sections of the theme',
      accepts: z.strictObject({
        title: z.string().trim().min(1).max(30),
        view: view({ projectId: z.string() }),
        /** The shape of the section until it is there. */
        loading: view({ projectId: z.string() }).optional(),
      }),
    },
  },
  settings: {
    /** Which of its two values each color has. A visitor can change it. */
    colorScheme: {
      label: 'Color scheme',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
        { value: 'system', label: 'System' },
      ],
    },
  },
});
