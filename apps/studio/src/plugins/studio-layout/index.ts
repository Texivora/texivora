import { core } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';

/** What Studio looks like around its pages. */
export const studioLayout = defineFeaturePlugin({
  name: 'Studio layout',
  about: {
    description: 'The menus, tabs and header around every page.',
  },
  uses: { core },
  components: { layout: {} },
  contributes: ({ core }, own) => [
    core.screen.add({ key: 'studio', view: own.layout }),
  ],
});
