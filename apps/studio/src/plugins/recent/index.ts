import { Heading, Stack } from '@texivora/base-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { home } from '@texivora/home-plugin';

/** What someone opened last, to go on with. */
export const recent = defineFeaturePlugin({
  name: 'Recent',
  about: {
    description: 'What you opened last, on the home screen.',
  },
  uses: { home, heading: Heading, stack: Stack },
  components: { list: {} },
  contributes: ({ home }, own) => [
    home.sections.add({ key: 'recent', label: 'Recent', view: own.list }),
  ],
});
