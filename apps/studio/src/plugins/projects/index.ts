import { Card } from '@texivora/card-ui-plugin';
import { home } from '@texivora/home-plugin';
import { definePlugin } from '@texivora/plugin-sdk';
import { search } from '@texivora/search-plugin';
import { studio } from '@texivora/studio-plugin';

/** Leads to projects, and to a new one. Studio still draws their screens. */
export const projects = definePlugin({
  type: 'feature',
  name: 'Projects',
  author: 'Texivora',
  uses: { home, studio, search, card: Card },
  components: { newCard: {} },
  contributes: ({ home, studio, search, card }, own) => [
    home.cards.add({
      key: 'open',
      label: 'Open a project',
      view: card.with({
        label: 'Open a project',
        icon: 'folder',
        onPress: search.open,
      }),
    }),
    home.cards.add({ key: 'new', label: 'New project', view: own.newCard }),
    studio.navigation.add({
      key: 'all',
      label: 'All projects',
      icon: 'grid',
      href: '/projects',
    }),
  ],
});
