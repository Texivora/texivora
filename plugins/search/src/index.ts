import { Row } from '@texivora/base-ui-plugin';
import { home } from '@texivora/home-plugin';
import { definePlugin } from '@texivora/plugin-sdk';

/** Finds projects, workspaces and what someone can do. */
export const search = definePlugin({
  type: 'feature',
  name: 'Search',
  author: 'Texivora',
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
