import { definePlugin } from '@texivora/plugin-sdk';

export const lucide = definePlugin({
  type: 'assets',
  name: 'Lucide',
  about: {
    description: 'Line icons for buttons, menus and headings.',
    category: 'Icons',
    icon: './icon.svg',
    sources: {
      website: {
        label: 'Website',
        url: 'https://lucide.dev',
        icon: './sources/website.svg',
      },
      github: {
        label: 'GitHub',
        url: 'https://github.com/lucide-icons/lucide',
        icon: './sources/github.svg',
      },
    },
    sections: [
      {
        type: 'gallery',
        title: 'Some of its icons',
        items: [
          { icon: 'house' },
          { icon: 'search' },
          { icon: 'heart' },
          { icon: 'calendar' },
          { icon: 'mail' },
          { icon: 'map-pin' },
          { icon: 'star' },
          { icon: 'shopping-cart' },
        ],
      },
      {
        type: 'text',
        text: 'Once installed, find them with the Icon tool in the page editor.',
      },
    ],
  },
  icons: {
    file: '@iconify-json/lucide/icons.json',
    license: {
      // Some icons come from Feather, which is under MIT.
      name: 'ISC and MIT',
      url: 'https://github.com/lucide-icons/lucide/blob/main/LICENSE',
    },
  },
});
