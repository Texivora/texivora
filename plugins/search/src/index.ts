import { Row } from '@texivora/base-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { home } from '@texivora/home-plugin';

/** Finds projects, workspaces and what someone can do. */
export const search = defineFeaturePlugin({
  name: 'Search',
  about: {
    description: 'The search on the home screen.',
  },
  uses: { home, row: Row },
  actions: { open: { label: 'Search Studio', browser: true } },
  contributes: ({ home, row }, own) => [
    home.sections.add({
      key: 'search',
      label: 'Search',
      view: row.with({
        label: 'Search projects, workspaces and commands',
        icon: 'search',
        onPress: own.open,
      }),
    }),
  ],
});
