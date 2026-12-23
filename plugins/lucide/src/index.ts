import { definePlugin } from '@texivora/plugin-sdk';

export const lucide = definePlugin({
  name: 'Lucide',
  contributions: {
    iconPack: {
      icons: '@iconify-json/lucide/icons.json',
      license: {
        name: 'ISC',
        url: 'https://github.com/lucide-icons/lucide/blob/main/LICENSE',
      },
    },
  },
});
