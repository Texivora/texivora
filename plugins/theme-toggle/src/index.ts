import { definePlugin } from '@texivora/plugin-sdk';

export { icons } from './icons';

const light = { value: 'light', label: 'Light', icon: './light.svg' } as const;
const dark = { value: 'dark', label: 'Dark', icon: './dark.svg' } as const;

export const themeToggle = definePlugin({
  type: 'feature',
  name: 'Theme toggle',
  author: 'Texivora',
  about: {
    description:
      'Lets visitors of a site switch between light and dark. Their browser remembers what they chose.',
  },
  elementActions: {
    toggleTheme: {
      label: 'Toggle theme',
      description: 'Switches between light and dark.',
      setting: 'colorScheme',
      options: [light, dark],
    },
    cycleTheme: {
      label: 'Cycle theme',
      description:
        'Switches between light, dark and what the visitor’s device is set to.',
      setting: 'colorScheme',
      options: [
        light,
        dark,
        { value: 'system', label: 'System', icon: './system.svg' },
      ],
    },
  },
});
