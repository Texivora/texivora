import { definePlugin } from '@texivora/plugin-sdk';

export const simpleIcons = definePlugin({
  type: 'assets',
  name: 'Simple Icons',
  about: {
    description: 'Logos of companies, apps and social networks.',
    category: 'Icons',
    icon: './icon.svg',
    sources: {
      website: {
        label: 'Website',
        url: 'https://simpleicons.org',
        icon: './sources/website.svg',
      },
      github: {
        label: 'GitHub',
        url: 'https://github.com/simple-icons/simple-icons',
        icon: './sources/github.svg',
      },
    },
    sections: [
      {
        type: 'gallery',
        title: 'Some of its icons',
        items: [
          { icon: 'github', label: 'GitHub' },
          { icon: 'instagram', label: 'Instagram' },
          { icon: 'youtube', label: 'YouTube' },
          { icon: 'facebook', label: 'Facebook' },
          { icon: 'tiktok', label: 'TikTok' },
          { icon: 'x', label: 'X' },
          { icon: 'whatsapp', label: 'WhatsApp' },
          { icon: 'discord', label: 'Discord' },
        ],
      },
      {
        type: 'text',
        text: 'Once installed, find them with the Icon tool in the page editor.',
      },
    ],
  },
  icons: {
    file: '@iconify-json/simple-icons/icons.json',
    license: {
      name: 'CC0-1.0',
      url: 'https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md',
    },
    // The files are free to use; the logos stay their owners' trademarks.
    brands: true,
  },
});
