import { defineFeaturePlugin } from '@texivora/define-plugin';
import { home } from '@texivora/home-plugin';

/** What the app is called, and its mark. */
export const branding = defineFeaturePlugin({
  name: 'Branding',
  about: {
    description: 'The name and logo on the home screen.',
  },
  uses: { home },
  components: { title: {} },
  contributes: ({ home }, own) => [
    home.header.add({ key: 'title', label: 'Title', view: own.title }),
  ],
});
