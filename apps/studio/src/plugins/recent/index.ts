import { Heading, Stack } from '@texivora/base-ui-plugin';
import { definePlugin } from '@texivora/define-plugin';
import { home } from '@texivora/home-plugin';

/** What someone opened last, to go on with. */
export const recent = definePlugin({
  type: 'feature',
  name: 'Recent',
  uses: { home, heading: Heading, stack: Stack },
  components: { list: {} },
  contributes: ({ home }, own) => [
    home.sections.add({ key: 'recent', label: 'Recent', view: own.list }),
  ],
});
