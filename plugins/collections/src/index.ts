import {
  changedItemInput,
  type chosenFrom,
  collectionItem,
  core,
  itemsAtOnce,
  itemsInput,
  newItemInput,
  projectCollection,
} from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import type { z } from 'zod';

const collection = projectCollection.shape.id.meta({
  title: 'Collection',
  chosenFrom: {
    query: 'list',
    value: 'id',
    label: 'name',
  } satisfies z.infer<typeof chosenFrom>,
});
const values = newItemInput.shape.values.meta({
  title: 'Values',
  description:
    'By the names of the fields, such as {"Title": "Hello", "Date": "2026-12-31"}. An image is the ID of one in the project.',
});
const isPublished = newItemInput.shape.isPublished.meta({
  title: 'Sites show it at once',
});

/** What the collections of a project have, for tools and other plugins. */
export const collections = defineFeaturePlugin({
  name: 'Collections',
  about: {
    description:
      'Lets the tools of a project see, add and change the items of its collections.',
  },
  uses: { core },
  queries: {
    list: core.queries.collections,
    items: {
      label: 'See items',
      input: itemsInput.extend({
        collection,
        search: itemsInput.shape.search.meta({
          title: 'Search',
          description: 'Only items with this in one of their texts.',
        }),
        page: itemsInput.shape.page.meta({
          title: 'Page',
          description: `Each page has up to ${itemsAtOnce} items. The total says whether there are more.`,
        }),
      }),
      output: core.queries.items.output,
    },
  },
  actions: {
    add: {
      label: 'Add items',
      input: newItemInput.extend({ collection, values, isPublished }),
      output: collectionItem,
    },
    change: {
      label: 'Change items',
      input: changedItemInput.extend({
        collection,
        item: changedItemInput.shape.item.meta({
          title: 'Item',
          description: 'Its ID or its address.',
        }),
        values: values.meta({
          title: 'Values',
          description:
            'Only those that change, by the names of the fields. A null empties one.',
        }),
        isPublished: isPublished.meta({
          title: 'Sites show it at once',
          description: 'Otherwise sites go on with what they show now.',
        }),
      }),
      output: collectionItem,
    },
  },
});
