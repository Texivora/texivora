import { editor } from '@texivora/editor-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import { theme } from '@texivora/theme-plugin';

const light = { value: 'light', icon: './light.svg' } as const;
const dark = { value: 'dark', icon: './dark.svg' } as const;

export const themeToggle = definePlugin({
  type: 'feature',
  name: 'Theme toggle',
  author: 'Texivora',
  about: {
    description:
      'Lets visitors of a site switch between light and dark. Their browser remembers what they chose.',
  },
  uses: { theme, editor },
  contributes: ({ theme, editor }) => [
    editor.elementActions.add({
      key: 'toggleTheme',
      label: 'Toggle theme',
      description: 'Switches between light and dark.',
      does: theme.colorScheme.cycle([light, dark]),
    }),
    editor.elementActions.add({
      key: 'cycleTheme',
      label: 'Cycle theme',
      description:
        'Switches between light, dark and what the visitor’s device is set to.',
      does: theme.colorScheme.cycle([
        light,
        dark,
        { value: 'system', icon: './system.svg' },
      ]),
    }),
  ],
});
