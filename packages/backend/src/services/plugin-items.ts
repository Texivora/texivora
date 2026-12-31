import {
  type changedItemInput,
  type collectionItem,
  core,
  itemsAtOnce,
  type itemsInput,
  type itemsPage,
  type newItemInput,
  type projectCollection,
} from '@texivora/core-plugin';
import {
  type CollectionFields,
  type ItemValues,
  itemTitle,
  PlatformError,
  PluginRefusedError,
} from '@texivora/kernel';
import { sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import type { z } from 'zod';
import {
  Collections,
  type SavedCollection,
  type SaveItemRow,
} from './collections';
import { writtenValues } from './draft-items';
import type { Holding } from './held-commits';
import { SiteData } from './site-data';

type Item = {
  id: string;
  slug: string;
  draft: ItemValues | null;
  published: ItemValues | null;
};

/** An item by the names of its fields, as plugins and agents know it. */
function shownItem(fields: CollectionFields, item: Item) {
  const values = item.draft ?? item.published ?? {};

  return {
    id: item.id,
    title: itemTitle(fields, values) || item.slug,
    address: item.slug,
    isPublished: item.published !== null,
    values: Object.fromEntries(
      fields.flatMap(({ id, name }) =>
        values[id] === undefined ? [] : [[name, values[id]] as const],
      ),
    ),
  } satisfies z.infer<typeof collectionItem>;
}

/** Whether saving an item can fill a field in, so that nobody has to. */
function isFilledIn(field: CollectionFields[number]) {
  return field.type === 'date' && field.autofill !== undefined;
}

/** What is checked before saving, which asks again for what is still missing. */
function fieldsToWrite(fields: CollectionFields): CollectionFields {
  return fields.map((field) =>
    isFilledIn(field) ? { ...field, required: false } : field,
  );
}

/** Saves an item together with everything else that a tool changes. */
function heldRow(holding: Holding): SaveItemRow {
  const commitSteps = holding.commitStepsOf(core.name);

  // Checked right before it, as an earlier step can take the same address.
  return (requires, statement, after) =>
    commitSteps(sql`1`, [{ requires, statement }], after);
}

/** Why it was not done, in words that whoever asked can use. */
function withReason<A, E, R>(change: Effect.Effect<A, E, R>) {
  return change.pipe(
    Effect.mapError((error) =>
      error instanceof PlatformError && error.status < 500
        ? new PluginRefusedError({ reason: error.message })
        : error,
    ),
  );
}

const makePluginItems = Effect.gen(function* () {
  const collections = yield* Collections;
  const siteData = yield* SiteData;

  /** The Backend with one of its collections, for someone in the project. */
  const find = Effect.fnUntraced(function* (projectId: string, id: string) {
    const { backendId, collections: all } =
      yield* collections.backendCollections(projectId);
    const collection = all.find((item) => item.id === id);

    if (!backendId || !collection) {
      return yield* Effect.fail(
        new PluginRefusedError({
          reason: 'The project does not have this collection any more.',
        }),
      );
    }

    return { backendId, collection };
  });

  const listCollections = (projectId: string) =>
    collections.backendCollections(projectId).pipe(
      Effect.map(({ collections: all }) =>
        all.map(
          ({ id, name, fields }) =>
            ({
              id,
              name,
              fields: fields.map((field) => ({
                name: field.name,
                type: field.type,
                isRequired: field.required && !isFilledIn(field),
                ...(field.type === 'choice' && { options: field.options }),
              })),
            }) satisfies z.infer<typeof projectCollection>,
        ),
      ),
    );

  const listItems = Effect.fnUntraced(function* (
    projectId: string,
    { collection: id, search, page }: z.infer<typeof itemsInput>,
  ) {
    const { backendId, collection } = yield* find(projectId, id);
    const { items, total } = yield* collections.listItems(
      projectId,
      backendId,
      id,
      'live',
      { search, page, pageSize: itemsAtOnce },
    );

    return {
      items: items.map((item) => shownItem(collection.fields, item)),
      total,
    } satisfies z.infer<typeof itemsPage>;
  });

  /** Sites read published items, so they are rendered once it is saved. */
  const shownOnSites = Effect.fnUntraced(function* (
    projectId: string,
    { id, fields }: SavedCollection,
    item: Item,
    isPublished: boolean,
  ) {
    if (isPublished) {
      yield* siteData.renderAfterChange(projectId, [id]);
    }

    return shownItem(fields, item);
  });

  const addItem = (
    projectId: string,
    { collection: id, values, isPublished }: z.infer<typeof newItemInput>,
    holding: Holding | undefined,
  ) =>
    withReason(
      Effect.gen(function* () {
        const { backendId, collection } = yield* find(projectId, id);
        const item = yield* collections.createItem(
          projectId,
          backendId,
          id,
          'live',
          {
            values: yield* writtenValues(
              fieldsToWrite(collection.fields),
              {},
              values,
              isPublished,
            ),
            publish: isPublished,
          },
          holding && heldRow(holding),
        );

        return yield* shownOnSites(projectId, collection, item, isPublished);
      }),
    );

  const changeItem = (
    projectId: string,
    {
      collection: id,
      item: wanted,
      values,
      isPublished,
    }: z.infer<typeof changedItemInput>,
    holding: Holding | undefined,
  ) =>
    withReason(
      Effect.gen(function* () {
        const { backendId, collection } = yield* find(projectId, id);
        const [current, another] = yield* collections.findLiveItems(
          projectId,
          backendId,
          id,
          wanted,
        );

        if (!current) {
          return yield* Effect.fail(
            new PluginRefusedError({
              reason: `${collection.name} has no item “${wanted}”.`,
            }),
          );
        }

        if (another) {
          return yield* Effect.fail(
            new PluginRefusedError({
              reason: `“${wanted}” is the ID of one item of ${collection.name} and the address of another. Change that address first.`,
            }),
          );
        }

        const item = yield* collections.saveItem(
          projectId,
          backendId,
          id,
          'live',
          current.id,
          current.revision,
          {
            values: yield* writtenValues(
              fieldsToWrite(collection.fields),
              current.draft ?? {},
              values,
              isPublished,
            ),
            publish: isPublished,
          },
          holding && heldRow(holding),
        );

        return yield* shownOnSites(projectId, collection, item, isPublished);
      }),
    );

  return { addItem, changeItem, listCollections, listItems };
});

/**
 * The live items of collections for plugins, by the names that people gave
 * things. Everything is checked for whoever asked, as it is in Studio.
 */
export class PluginItems extends Context.Service<PluginItems>()(
  '@texivora/backend/PluginItems',
  { make: makePluginItems },
) {
  static layer = Layer.effect(PluginItems, PluginItems.make);
}
