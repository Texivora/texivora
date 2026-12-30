import { definePlugin } from '@texivora/plugin-sdk';

/** How a site looks, for other plugins to build on. */
export const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  author: 'Texivora',
  actions: {
    edit: { label: 'Change the theme' },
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
