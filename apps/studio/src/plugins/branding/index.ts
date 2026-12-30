import { definePlugin } from '@texivora/define-plugin';
import { home } from '@texivora/home-plugin';

/** What the app is called, and its mark. */
export const branding = definePlugin({
  type: 'feature',
  name: 'Branding',
  uses: { home },
  components: { title: {} },
  contributes: ({ home }, own) => [
    home.header.add({ key: 'title', label: 'Title', view: own.title }),
  ],
});
