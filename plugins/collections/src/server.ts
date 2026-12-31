import { core } from '@texivora/core-plugin';
import { defineServer } from '@texivora/plugin-sdk';
import { collections } from './index';

const collectionsServer = defineServer(collections, {
  queries: {
    list: ({ use }) => use(core).query('collections'),
    items: ({ use }, input) => use(core).query('items', input),
  },
  actions: {
    add: ({ use }, input) => use(core).action('addItem', input),
    change: ({ use }, input) => use(core).action('changeItem', input),
  },
});

/** What the backend runs. Every project has it. */
export const server = {
  id: 'collections',
  name: 'collections',
  isBuiltIn: true,
  plugin: collections,
  server: collectionsServer,
  tables: {},
};
