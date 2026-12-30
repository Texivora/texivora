import { core } from '@texivora/core-plugin';
import { definePlugin } from '@texivora/plugin-sdk';

/** What Studio looks like around its pages. */
export const studioLayout = definePlugin({
  type: 'feature',
  name: 'Studio layout',
  author: 'Texivora',
  uses: { core },
  components: { layout: {} },
  contributes: ({ core }, own) => [
    core.screen.add({ key: 'studio', view: own.layout }),
  ],
});
