import type { McpServer } from '@modelcontextprotocol/server';
import { collectionName, collectionSlug, variableName } from '@texivora/kernel';
import { z } from 'zod';
import type { OperationCalls } from '../private/operations/calls';
import { collectionFieldEdits, newFields } from '../services/draft-collections';
import { writtenSource } from '../services/draft-data';
import { namedValues, newItems } from '../services/draft-items';
import { answer, draftInput, writes } from './tool';

const address = collectionSlug.describe(
  'Its address without a slash, such as posts. Left out, it follows the name.',
);
const newCollectionInput = draftInput.extend({
  name: collectionName.describe('What to call it, such as “Posts”.'),
  address: address.optional(),
  fields: newFields.describe(
    'Its fields, in order. The first text field is the title of an item. read_guide has their format.',
  ),
});
const collectionInput = draftInput.extend({
  collectionId: z
    .uuid()
    .describe('The collection’s ID, from create_collection or read_project.'),
});
const { addFields, changeFields, removeFields, fieldOrder } =
  collectionFieldEdits.shape;
const collectionEditInput = collectionInput.extend({
  name: collectionName.optional().describe('A new name for it.'),
  address: collectionSlug.optional().describe('A new address for it.'),
  addFields: addFields.describe(
    'Fields to add after the ones it has, as in create_collection.',
  ),
  changeFields: changeFields.describe(
    'Changes to fields it has. `field` is the name of the field as it is now, and the rest is only what changes, such as a new `name` or `type`.',
  ),
  removeFields: removeFields.describe('The names of fields to remove.'),
  fieldOrder: fieldOrder.describe(
    'The names of its fields in the order you want, after your other changes. Those you leave out come last, as they are.',
  ),
});
const newItemsInput = collectionInput.extend({
  items: newItems.describe(
    'Up to 50 items, each with its `values` by the names of the fields. Its `slug` is its address, which follows its title if you leave it out. With `"published": false`, sites do not show it yet.',
  ),
});
const itemInput = draftInput.extend({
  itemId: z
    .uuid()
    .describe('The item’s ID, from create_items or read_collection.'),
});
const itemEditInput = itemInput.extend({
  values: namedValues
    .optional()
    .describe(
      'Only the values that change, by the names of the fields. A null empties one.',
    ),
  address: collectionSlug.optional().describe('A new address for it.'),
  published: z
    .boolean()
    .optional()
    .describe(
      'Whether sites show it once the person accepts it. Left out, that stays as it is.',
    ),
});
const source = writtenSource.describe(
  'Where its data comes from: a query over collections, one fixed value, or a parameter of the page’s address. read_guide has the format.',
);
const newVariableInput = draftInput.extend({
  name: variableName.describe('What to call it, such as “All posts”.'),
  source,
});
const variableInput = draftInput.extend({
  variableId: z
    .uuid()
    .describe('The variable’s ID, from create_variable or read_page.'),
});
const variableEditInput = variableInput.extend({
  name: variableName.optional().describe('A new name for it.'),
  source: source.optional(),
});

type SavedCollection = Awaited<
  ReturnType<OperationCalls['appDrafts']['changeCollection']>
>;

function savedCollection({
  id,
  name,
  slug,
  revision,
  fields,
  effects = [],
}: Omit<SavedCollection, 'effects'> &
  Partial<Pick<SavedCollection, 'effects'>>) {
  return answer({
    collectionId: id,
    name,
    address: slug,
    revision,
    fields,
    // What the person has to know before they accept it.
    warnings: effects.length > 0 ? effects : undefined,
  });
}

type SavedVariable = Awaited<
  ReturnType<OperationCalls['appDrafts']['addVariable']>
>;

function savedVariable({ id, name, revision, columns }: SavedVariable) {
  return answer({ variableId: id, name, revision, columns });
}

/** Tools that give an app its content, in a draft of it. */
export function registerDataTools(
  server: McpServer,
  operations: OperationCalls,
) {
  server.registerTool(
    'create_collection',
    {
      title: 'Add a collection to a draft',
      description:
        'Adds a collection to a draft of an app, for content there is more than one of and that people keep editing, such as posts, projects or team members. A draft holds up to 10. Pages show its items through a variable.',
      inputSchema: newCollectionInput,
      annotations: writes,
    },
    async ({ address: slug, ...collection }) =>
      savedCollection(
        await operations.appDrafts.addCollection({ ...collection, slug }),
      ),
  );

  server.registerTool(
    'edit_collection',
    {
      title: 'Edit a collection of a draft',
      description:
        'Changes the name, the address or the fields of a collection: adds, changes, removes and sorts them. In a draft from edit_app, that is any collection of the project: the draft has it from its first edit on. A field with a new name keeps its values. With a new type, they are converted, and the answer warns you about those that cannot be. A field that a variable reads cannot go, so change that variable first.',
      inputSchema: collectionEditInput,
      annotations: writes,
    },
    async ({ address: slug, ...changes }) =>
      savedCollection(
        await operations.appDrafts.changeCollection({ ...changes, slug }),
      ),
  );

  server.registerTool(
    'remove_collection',
    {
      title: 'Remove a collection from a draft',
      description:
        'Removes a collection with all of its items from a draft of an app, once nothing else in the draft uses it. In a draft from edit_app, it takes back your changes to a collection, and never deletes one that the project has.',
      inputSchema: collectionInput,
      annotations: { ...writes, destructiveHint: true },
    },
    async (input) => {
      await operations.appDrafts.removeCollection(input);

      return answer({ removed: input.collectionId });
    },
  );

  server.registerTool(
    'create_items',
    {
      title: 'Add items to a collection',
      description:
        'Adds items to a collection, all of them or none. In a draft from edit_app, that can also be a collection the project has already. A draft holds up to 200 new and changed items. Use the real content the person gave you. They are published when the person accepts them.',
      inputSchema: newItemsInput,
      annotations: writes,
    },
    async (input) =>
      answer({
        items: (await operations.appDrafts.addItems(input)).map(
          ({ id, slug }) => ({ itemId: id, address: slug }),
        ),
      }),
  );

  server.registerTool(
    'edit_item',
    {
      title: 'Edit an item',
      description:
        'Changes some values or the address of an item, or whether sites show it. In a draft from edit_app, that is any live item of the project: the draft has it from its first edit on. read_collection has what is in it.',
      inputSchema: itemEditInput,
      annotations: writes,
    },
    async ({ address: slug, ...changes }) => {
      const item = await operations.appDrafts.changeItem({ ...changes, slug });

      return answer({
        itemId: item.id,
        address: item.slug,
        revision: item.revision,
      });
    },
  );

  server.registerTool(
    'remove_item',
    {
      title: 'Remove an item from a draft',
      description:
        'Removes an item from a draft, once no other item points at it. In a draft from edit_app, it takes back your changes to an item, and never deletes one that the project has.',
      inputSchema: itemInput,
      annotations: { ...writes, destructiveHint: true },
    },
    async (input) => {
      await operations.appDrafts.removeItem(input);

      return answer({ removed: input.itemId });
    },
  );

  server.registerTool(
    'create_variable',
    {
      title: 'Add a variable to a draft',
      description:
        'Adds a variable to a draft of an app, which its pages show data with: the rows of a query over the draft’s collections and the project’s own, a fixed value, or a part of the address. The answer has its columns, and elements name one by its `key`.',
      inputSchema: newVariableInput,
      annotations: writes,
    },
    async (input) =>
      savedVariable(await operations.appDrafts.addVariable(input)),
  );

  server.registerTool(
    'edit_variable',
    {
      title: 'Edit a variable of a draft',
      description:
        'Changes the name of a variable, or where its data comes from. Every page that shows it follows. In a draft from edit_app, that is any variable the app has: the draft has it from its first edit on. A column that pages show cannot go, so change those pages first.',
      inputSchema: variableEditInput,
      annotations: writes,
    },
    async (input) =>
      savedVariable(await operations.appDrafts.changeVariable(input)),
  );

  server.registerTool(
    'remove_variable',
    {
      title: 'Remove a variable from a draft',
      description:
        'Removes a variable from a draft of an app, once no page or component of the draft uses it. In a draft from edit_app, it takes back your changes to a variable, and never deletes one that the project has.',
      inputSchema: variableInput,
      annotations: { ...writes, destructiveHint: true },
    },
    async (input) => {
      await operations.appDrafts.removeVariable(input);

      return answer({ removed: input.variableId });
    },
  );
}
