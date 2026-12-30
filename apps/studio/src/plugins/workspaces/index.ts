import { Card } from '@texivora/card-ui-plugin';
import { home } from '@texivora/home-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import { search } from '@texivora/search-plugin';
import { studio } from '@texivora/studio-plugin';

/** Leads to workspaces, and to a new one. Studio still draws their screens. */
export const workspaces = definePlugin({
  type: 'feature',
  name: 'Workspaces',
  author: 'Texivora',
  uses: { home, studio, search, card: Card },
  contributes: ({ home, studio, search, card }) => [
    home.cards.add({
      key: 'select',
      label: 'Select a workspace',
      view: card.with({
        label: 'Select a workspace',
        icon: 'layers',
        onPress: search.open,
      }),
    }),
    home.cards.add({
      key: 'new',
      label: 'New workspace',
      view: card.with({
        label: 'New workspace',
        icon: 'plus',
        href: '/workspaces?editor=new',
      }),
    }),
    studio.navigation.add({
      key: 'all',
      label: 'Manage workspaces',
      icon: 'layers',
      href: '/workspaces',
    }),
  ],
});
