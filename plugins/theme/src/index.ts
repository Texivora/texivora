import { action, definePlugin, setting } from '@texivora/plugin-sdk';

/** How a site looks, for other plugins to build on. */
export const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  author: 'Texivora',
  offers: {
    edit: action({ label: 'Change the theme' }),
    /** Which of its two values each color has. A visitor can change it. */
    colorScheme: setting({
      label: 'Color scheme',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
        { value: 'system', label: 'System' },
      ],
    }),
  },
});
