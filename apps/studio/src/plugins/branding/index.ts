import { home } from '@texivora/home-plugin';
import { definePlugin } from '@texivora/plugin-sdk';

/** What the app is called, and its mark. */
export const branding = definePlugin({
  type: 'feature',
  name: 'Branding',
  author: 'Texivora',
  uses: { home },
  components: { title: {} },
  contributes: ({ home }, own) => [
    home.header.add({ key: 'title', label: 'Title', view: own.title }),
  ],
});
