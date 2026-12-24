import { definePlugin } from '@texivora/plugin-sdk';

export const lucide = definePlugin({
  type: 'assets',
  name: 'Lucide',
  icons: {
    file: '@iconify-json/lucide/icons.json',
    license: {
      // Some icons come from Feather, which is under MIT.
      name: 'ISC and MIT',
      url: 'https://github.com/lucide-icons/lucide/blob/main/LICENSE',
    },
  },
});
