import { definePlugin } from '@texivora/plugin-sdk';

export const simpleIcons = definePlugin({
  name: 'Simple Icons',
  contributions: {
    iconPack: {
      icons: '@iconify-json/simple-icons/icons.json',
      license: {
        name: 'CC0-1.0',
        url: 'https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md',
      },
      // The files are free to use; the logos stay their owners' trademarks.
      brands: true,
    },
  },
});
