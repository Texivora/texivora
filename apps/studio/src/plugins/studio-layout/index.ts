import { core } from '@texivora/core-plugin';
import { definePlugin } from '@texivora/define-plugin';

/** What Studio looks like around its pages. */
export const studioLayout = definePlugin({
  type: 'feature',
  name: 'Studio layout',
  uses: { core },
  components: { layout: {} },
  contributes: ({ core }, own) => [
    core.screen.add({ key: 'studio', view: own.layout }),
  ],
});
