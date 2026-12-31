import { collectionItems, draftChanges } from '@texivora/database/schema';
import {
  AppDraftError,
  autofilledValues,
  type CollectionFields,
  collectionSlug,
  freeSlug,
  type ItemEnvironment,
  type ItemValues,
  itemReferences,
  itemSlugBase,
  itemTitle,
  itemValues,
  maximumCollectionItems,
  maximumItemValuesSize,
  missingRequiredFields,
  PageEditError,
  readItemValues,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { and, eq, inArray, isNull, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import type { SavedCollection } from './collections';
import { Database } from './database';
import {
  convertedValues,
  valuesWithoutChanges,
} from './draft-collection-changes';
import {
  type Draft,
  type DraftCollection,
  type DraftContents,
  DraftStore,
  refuse,
  requireKept,
  roomInDraft,
} from './draft-store';
import { knownFields, parameterChunks } from './field-conversions';
import { parseInput } from './input';
import { Variables } from './variables';

/** How many items a draft holds. */
const maximumDraftItems = 200;
/** The most text of new items that one statement takes. */
const maximumNewItemsSize = 1_000_000;

/** An item's values by the names of its fields. A null empties one. */
export const namedValues = z.record(z.string(), z.unknown());
export const newItems = z
  .array(
    z.strictObject({
      values: namedValues,
      slug: collectionSlug.optional(),
      published: z.boolean().optional(),
    }),
  )
  .min(1)
  .max(50);

export const draftedItem = z.strictObject({
  collectionId: z.uuid(),
  slug: collectionSlug,
  values: z.record(z.string(), z.unknown()),
  // Whether sites show it once the person accepts it.
  published: z.boolean().default(true),
  // The saved revision it started from, for an item the project has already.
  base: z.int().positive().optional(),
  // Whether it is only taken off sites, and otherwise stays as people have it.
  hidesOnly: z.boolean().optional(),
});

type NewItem = z.infer<typeof newItems>[number];
type ItemInput = {
  values?: Record<string, unknown> | undefined;
  slug?: string | undefined;
  published?: boolean | undefined;
};
export type DraftItem = Omit<z.infer<typeof draftedItem>, 'values'> & {
  id: string;
  revision: number;
  values: ItemValues;
};
type SavedItem = Pick<
  typeof collectionItems.$inferSelect,
  | 'id'
  | 'collectionId'
  | 'slug'
  | 'revision'
  | 'draft'
  | 'published'
  | 'publishedRevision'
>;
/** A collection of the project with the fields a draft gives it. */
type ItemCollection = {
  id: string;
  name: string;
  fields: CollectionFields;
  before: SavedCollection;
};
/** New and changed items of collections that the project has already. */
export type ItemEdits = {
  collections: ItemCollection[];
  items: (DraftItem & { before: SavedItem | undefined })[];
};

/** A draft with every collection its pages can read. */
type OpenDraft = {
  draft: Draft;
  drafted: DraftContents;
  backendId: string | null;
  collections: readonly QueryCollection[];
  /** The project's own, as they are without the draft. */
  saved: readonly SavedCollection[];
};

export const noItemEdits: ItemEdits = { collections: [], items: [] };

/** What a person calls an item. */
export function itemName(
  fields: CollectionFields,
  { slug, values }: Pick<DraftItem, 'slug' | 'values'>,
) {
  return itemTitle(fields, values) || slug;
}

/** An item's values with those someone wrote by the names of its fields. */
export function writtenValues(
  fields: CollectionFields,
  saved: ItemValues,
  written: Record<string, unknown>,
  /** What is not published can still miss required values. */
  complete: boolean,
) {
  const values: Record<string, unknown> = { ...saved };

  for (const [name, value] of Object.entries(written)) {
    const field = fields.find(
      (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
    );

    if (!field) {
      return refuse(
        `There is no field "${name}". There are: ${fields.map((item) => item.name).join(', ')}.`,
      );
    }

    values[field.id] = value ?? undefined;
  }

  const parsed = itemValues(fields, { complete }).safeParse(values);

  if (!parsed.success) {
    return refuse(
      parsed.error.issues
        .slice(0, 5)
        .map(({ path: [id, ...rest], message }) =>
          [fields.find((field) => field.id === id)?.name, ...rest, message]
            .filter(Boolean)
            .join(': '),
        )
        .join('\n'),
    );
  }

  if (JSON.stringify(parsed.data).length > maximumItemValuesSize) {
    return refuse('An item holds up to 64 KB. Shorten its texts.');
  }

  return Effect.succeed(parsed.data);
}

/**
 * Items as they are saved. Those of a collection whose changes stay in the
 * draft go back to the fields it has, unless they need the changed ones.
 */
function placedItems(
  { collections, items }: ItemEdits,
  left: readonly string[],
) {
  const placed: ItemEdits['items'] = [];

  for (const item of items) {
    const { id, name, fields, before } = collections.find(
      (one) => one.id === item.collectionId,
    )!;

    if (!left.includes(id)) {
      placed.push(item);
      continue;
    }

    const { values, lost } = valuesWithoutChanges(
      item.values,
      JSON.parse(item.before?.draft ?? '{}'),
      fields,
      before.fields,
    );
    // A new one is copied from the draft as it is there.
    const [needed] = item.before
      ? lost
      : [
          ...lost,
          ...before.fields.filter(
            (field) =>
              JSON.stringify(values[field.id]) !==
              JSON.stringify(item.values[field.id]),
          ),
        ];

    if (needed) {
      return refuse(
        `${itemName(fields, item)} fills in ${needed.name}, which the draft changes in ${name}, and that is left out. Accept the change to ${name} too.`,
      );
    }

    placed.push({ ...item, values });
  }

  return Effect.succeed({
    collections: collections.map((collection) =>
      left.includes(collection.id)
        ? { ...collection, fields: collection.before.fields }
        : collection,
    ),
    items: placed,
  } satisfies ItemEdits);
}

/** The live items of a collection, as they were read. */
type ItemsState = { id: string; state: string; items: number };

// Each item with what of it is saved and published, so that no two sets of
// items are the same text.
const itemsState = sql`(SELECT coalesce(group_concat(item, ' '), '') FROM (SELECT rowid || '/' || revision || '/' || coalesce(published_revision, '') || '/' || (published IS NOT NULL) AS item FROM collection_items WHERE collection_id = seen.value AND environment = 'live' AND deleted_at IS NULL ORDER BY rowid))`;

/** Whether the live items of some collections are still as they were read. */
export function itemsUnchanged(states: readonly ItemsState[]) {
  return sql`NOT EXISTS (SELECT 1 FROM (SELECT value ->> '$.id' AS value, value ->> '$.state' AS state FROM json_each(${JSON.stringify(states)})) AS seen WHERE seen.state <> ${itemsState})`;
}

/**
 * The IDs among what items point at that neither the project nor the draft
 * has. What the draft deletes is not there, and what is left out of the draft
 * does not count.
 */
function missingReferences(
  projectId: string,
  draftId: string,
  references: ReturnType<typeof itemReferences>,
  leftOut: readonly string[],
) {
  const { assetIds, pageIds, items } = references;
  const drafted = (kind: 'page' | 'item' | 'image' | 'removal') =>
    sql`SELECT 1 FROM draft_changes WHERE draft_id = ${draftId} AND kind = ${kind} AND resource_id NOT IN (SELECT value FROM json_each(${JSON.stringify(leftOut)}))`;

  const removed = sql`${drafted('removal')} AND resource_id = target.value`;

  return sql`SELECT target.value AS id FROM json_each(${JSON.stringify(assetIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_assets WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL AND NOT EXISTS (${removed})) AND NOT EXISTS (${drafted('image')} AND resource_id = target.value) UNION ALL SELECT target.value FROM json_each(${JSON.stringify(pageIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL AND NOT EXISTS (${removed})) AND NOT EXISTS (${drafted('page')} AND resource_id = target.value) UNION ALL SELECT target.value ->> '$.itemId' FROM json_each(${JSON.stringify(items)}) target WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = target.value ->> '$.itemId' AND collection_id = target.value ->> '$.collectionId' AND environment = 'live' AND application_id = ${projectId} AND deleted_at IS NULL AND NOT EXISTS (${drafted('removal')} AND resource_id = target.value ->> '$.itemId')) AND NOT EXISTS (${drafted('item')} AND resource_id = target.value ->> '$.itemId' AND document ->> '$.collectionId' = target.value ->> '$.collectionId')`;
}

/** What several items point at, together. */
export function allReferences(
  items: readonly { fields: CollectionFields; values: ItemValues }[],
) {
  const references = items.map(({ fields, values }) =>
    itemReferences(fields, values),
  );

  return {
    assetIds: references.flatMap(({ assetIds }) => assetIds),
    pageIds: references.flatMap(({ pageIds }) => pageIds),
    items: references.flatMap(({ items: pointed }) => pointed),
  };
}

/**
 * Whether no other item has the address: neither in the draft, nor in the
 * project. An address that the draft takes from another item counts as taken,
 * since the person can accept one and leave the other out.
 */
function addressFree(
  draftId: string,
  { id, collectionId, slug }: Pick<DraftItem, 'id' | 'collectionId' | 'slug'>,
) {
  return sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'item' AND resource_id <> ${id} AND document ->> '$.collectionId' = ${collectionId} AND document ->> '$.slug' = ${slug}) AND NOT EXISTS (SELECT 1 FROM collection_items WHERE collection_id = ${collectionId} AND environment = 'live' AND slug = ${slug} AND id <> ${id} AND deleted_at IS NULL)`;
}

/**
 * The items that agents add to a draft, and those of the project that they
 * change. A draft of a new app only fills its own collections.
 */
const makeDraftItems = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query } = database;
  const store = yield* DraftStore;
  const variables = yield* Variables;
  const { scope, readDraft, readDrafted, retried } = store;

  /** The draft as it is now, with every collection its pages can read. */
  const open = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
  ) {
    const draft = yield* readDraft(projectId, draftId);
    const drafted = yield* readDrafted(draftId, draft.app.id);
    const { backendId, collections, saved } =
      yield* variables.backendCollections(projectId, drafted);

    return {
      draft,
      drafted,
      backendId,
      collections,
      saved,
    } satisfies OpenDraft;
  });

  /** A collection whose items the draft can change. `own` is its change. */
  const openCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
  ) {
    const { draft, drafted, collections } = yield* open(projectId, draftId);
    yield* requireKept(draft, collectionId);
    const own = drafted.collections.find(({ id }) => id === collectionId);
    const collection = collections.find(({ id }) => id === collectionId);

    if (!collection || !(own || draft.edits)) {
      return yield* Effect.fail(new AppDraftError({ reason: 'collection' }));
    }

    return {
      draft,
      collection,
      own,
      isNew: own !== undefined && own.base === undefined,
    };
  });

  /** The draft's items of some collections in the order they were added. */
  const readItems = Effect.fnUntraced(function* (
    draftId: string,
    collections: readonly QueryCollection[],
  ) {
    const rows = yield* store.readDocuments(draftId, ['item']);
    const fields = new Map(collections.map((item) => [item.id, item.fields]));
    const items: DraftItem[] = [];

    for (const { id, revision, document } of rows) {
      const item = yield* parseInput(draftedItem, JSON.parse(document));
      const itsFields = fields.get(item.collectionId);

      if (itsFields) {
        items.push({
          ...item,
          id,
          revision,
          // Someone can change the fields while an agent works.
          values: readItemValues([...itsFields], item.values),
        });
      }
    }

    return items;
  });

  /** The project's live items, as they are saved now. */
  function readSaved(projectId: string, itemIds: readonly string[]) {
    return query(() =>
      db
        .select({
          id: collectionItems.id,
          collectionId: collectionItems.collectionId,
          slug: collectionItems.slug,
          revision: collectionItems.revision,
          draft: collectionItems.draft,
          published: collectionItems.published,
          publishedRevision: collectionItems.publishedRevision,
        })
        .from(collectionItems)
        .where(
          and(
            eq(collectionItems.applicationId, projectId),
            eq(collectionItems.environment, 'live'),
            isNull(collectionItems.deletedAt),
            sql`${collectionItems.id} IN (SELECT value FROM json_each(${JSON.stringify(itemIds)}))`,
          ),
        ),
    );
  }

  /**
   * How many live items each of some collections has, with a text that is
   * another one once any of them was added, saved, published, taken back or
   * deleted.
   */
  function readStates(collectionIds: readonly string[]) {
    return query(() =>
      db.all<ItemsState>(
        sql`SELECT seen.value AS id, ${itemsState} AS state, (SELECT count(*) FROM collection_items WHERE collection_id = seen.value AND environment = 'live' AND deleted_at IS NULL) AS items FROM json_each(${JSON.stringify(collectionIds)}) AS seen`,
      ),
    );
  }

  /** The address of every live item that some collections of the project have. */
  const readAddresses = Effect.fnUntraced(function* (
    collectionIds: readonly string[],
  ) {
    return collectionIds.length > 0
      ? yield* query(() =>
          db
            .select({
              id: collectionItems.id,
              collectionId: collectionItems.collectionId,
              slug: collectionItems.slug,
            })
            .from(collectionItems)
            .where(
              and(
                inArray(collectionItems.collectionId, [...collectionIds]),
                eq(collectionItems.environment, 'live'),
                isNull(collectionItems.deletedAt),
              ),
            ),
        )
      : [];
  });

  const requireReferences = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    items: readonly { fields: CollectionFields; values: ItemValues }[],
    leftOut: readonly string[] = [],
  ) {
    const missing = missingReferences(
      projectId,
      draftId,
      allReferences(items),
      leftOut,
    );
    const rows = yield* query(() => db.all<{ id: string }>(missing));

    if (rows.length > 0) {
      return yield* refuse(
        `Items point at an image, a page or an item that is not there: ${rows.map(({ id }) => id).join(', ')}.`,
      );
    }

    return sql`NOT EXISTS (${missing})`;
  });

  const addItems = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
    input: readonly NewItem[],
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { draft, collection, own, isNew } = yield* openCollection(
          projectId,
          draftId,
          collectionId,
        );

        if (draft.items.length + input.length > maximumDraftItems) {
          return yield* Effect.fail(new AppDraftError({ reason: 'items' }));
        }

        const fields = [...collection.fields];
        const today = new Date().toISOString().slice(0, 10);
        const others = yield* readItems(draftId, [collection]);
        const saved = isNew ? [] : yield* readAddresses([collectionId]);
        const added = others.filter(({ base }) => base === undefined);

        if (
          saved.length + added.length + input.length >
          maximumCollectionItems
        ) {
          return yield* refuse(
            `A collection has up to ${maximumCollectionItems} items, and this one has ${saved.length}.`,
          );
        }

        const taken = new Set([...others, ...saved].map(({ slug }) => slug));
        const items: DraftItem[] = [];

        for (const {
          values: written,
          slug: chosen,
          published = true,
        } of input) {
          const values = yield* writtenValues(fields, {}, written, published);

          if (chosen && taken.has(chosen)) {
            return yield* refuse(
              `Another item already has the address "${chosen}".`,
            );
          }

          const slug = chosen ?? freeSlug(itemSlugBase(fields, values), taken);
          const created = autofilledValues(fields, values, 'created', today);
          taken.add(slug);
          items.push({
            id: crypto.randomUUID(),
            revision: 1,
            collectionId,
            slug,
            // It is published as soon as the person accepts it.
            values: published
              ? autofilledValues(fields, created, 'published', today)
              : created,
            published,
          });
        }

        const rows = JSON.stringify(
          items.map(({ id, revision: _, ...document }) => ({ id, document })),
        );

        if (rows.length > maximumNewItemsSize) {
          return yield* refuse('This is too much at once. Add fewer items.');
        }

        const referencesValid = yield* requireReferences(
          projectId,
          draftId,
          items.map(({ values }) => ({ fields, values })),
        );
        const slugs = sql`(SELECT value ->> '$.document.slug' FROM json_each(${rows}))`;
        const changeUnchanged = own
          ? sql`EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'collection' AND resource_id = ${collectionId} AND revision = ${own.revision})`
          : sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'collection' AND resource_id = ${collectionId})`;
        const collectionUnchanged = isNew
          ? changeUnchanged
          : sql`${changeUnchanged} AND EXISTS (SELECT 1 FROM project_collections WHERE id = ${collectionId} AND deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM collection_items WHERE collection_id = ${collectionId} AND environment = 'live' AND deleted_at IS NULL AND slug IN ${slugs})`;
        yield* store.writeDraft(
          projectId,
          draftId,
          sql`${roomInDraft(draftId, 'item', maximumDraftItems, items.length)} AND ${referencesValid} AND ${collectionUnchanged} AND NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'item' AND document ->> '$.collectionId' = ${collectionId} AND document ->> '$.slug' IN ${slugs})`,
          [
            db
              .insert(draftChanges)
              .select(
                sql`SELECT ${draftId}, 'item', item.value ->> '$.id', 1, item.value -> '$.document' FROM json_each(${rows}) AS item WHERE TRUE`,
              ),
          ],
        );

        return items;
      }),
    );
  });

  /** An item the draft does not change yet, as people edit it now. */
  const savedItem = Effect.fnUntraced(function* (
    projectId: string,
    {
      collections,
      saved: savedCollections,
    }: Pick<OpenDraft, 'collections' | 'saved'>,
    itemId: string,
  ) {
    const [saved] = yield* readSaved(projectId, [itemId]);
    const fields = collections.find(
      ({ id }) => id === saved?.collectionId,
    )?.fields;
    const collection = savedCollections.find(
      ({ id }) => id === saved?.collectionId,
    );

    if (!saved || !fields || !collection) {
      return yield* Effect.fail(new AppDraftError({ reason: 'item' }));
    }

    return {
      id: itemId,
      revision: 0,
      collectionId: saved.collectionId,
      slug: saved.slug,
      values: convertedValues(
        fields,
        knownFields(collection),
        JSON.parse(saved.draft),
      ),
      published: saved.published !== null,
      base: saved.revision,
      hidesOnly: true,
    } satisfies DraftItem;
  });

  /**
   * Changes the values an item is given, and keeps the others. The first
   * change to one the project has already takes it into the draft.
   */
  const changeItem = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    itemId: string,
    input: ItemInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const opened = yield* open(projectId, draftId);
        const { draft, drafted, collections } = opened;
        const items = yield* readItems(draftId, collections);
        const own = items.find(({ id }) => id === itemId);
        yield* requireKept(draft, itemId);

        if (!own && draft.items.length >= maximumDraftItems) {
          return yield* Effect.fail(new AppDraftError({ reason: 'items' }));
        }

        const saved =
          own ??
          (yield* savedItem(
            projectId,
            draft.edits
              ? opened
              : { ...opened, collections: drafted.collections },
            itemId,
          ));
        const { collectionId, base } = saved;
        const fields = [
          ...collections.find(({ id }) => id === collectionId)!.fields,
        ];
        const { slug = saved.slug, published = saved.published } = input;
        const free = addressFree(draftId, { id: itemId, collectionId, slug });
        const [address] = yield* query(() =>
          db.all<{ free: number }>(sql`SELECT ${free} AS free`),
        );

        if (!address?.free) {
          return yield* refuse(
            `Another item already has the address "${slug}".`,
          );
        }

        const written = yield* writtenValues(
          fields,
          saved.values,
          input.values ?? {},
          published,
        );
        const values =
          published && !saved.published
            ? autofilledValues(
                fields,
                written,
                'published',
                new Date().toISOString().slice(0, 10),
              )
            : written;
        const referencesValid = yield* requireReferences(projectId, draftId, [
          { fields, values },
        ]);
        const document = {
          collectionId,
          slug,
          values,
          published,
          base,
          hidesOnly:
            saved.hidesOnly &&
            !published &&
            Object.keys(input.values ?? {}).length === 0 &&
            input.slug === undefined,
        };
        const guard = sql`${referencesValid} AND ${free}`;

        if (!own) {
          yield* store.insertChange(
            projectId,
            draftId,
            { kind: 'item', id: itemId, document },
            sql`${guard} AND ${roomInDraft(draftId, 'item', maximumDraftItems)}`,
          );

          return { ...document, id: itemId, revision: 1 };
        }

        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'item',
          saved,
          document,
          guard,
        );

        return { ...document, id: itemId, revision };
      }),
    );
  });

  /** A collection with the items that the draft has for it. */
  const readCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
  ) {
    yield* scope(projectId);
    const { draft, collection, own, isNew } = yield* openCollection(
      projectId,
      draftId,
      collectionId,
    );

    return {
      ...collection,
      /** That of its change, if the draft adds or changes it. */
      revision: own?.revision,
      /** Whether only the draft has it. */
      isNew,
      items: yield* readItems(draftId, [collection]),
      /** What the draft deletes, items or not. */
      removedIds: draft.removed.map(({ id }) => id),
    };
  });

  /**
   * The items a draft adds to the project's collections or changes there,
   * with the saved ones. One that was deleted since stays deleted.
   */
  const readEdits = Effect.fnUntraced(function* (
    projectId: string,
    { draft, collections, saved }: Omit<OpenDraft, 'backendId' | 'drafted'>,
  ) {
    if (draft.items.length === 0) {
      return noItemEdits;
    }

    const all = yield* readItems(draft.id, collections);
    const edited = saved.flatMap((before) => {
      const fields = collections.find(({ id }) => id === before.id)?.fields;

      return fields &&
        all.some(({ collectionId }) => collectionId === before.id)
        ? [{ id: before.id, name: before.name, fields: [...fields], before }]
        : [];
    });
    const items = all.filter(({ collectionId }) =>
      edited.some(({ id }) => id === collectionId),
    );
    const savedItems = yield* readSaved(
      projectId,
      items.flatMap(({ id, base }) => (base ? [id] : [])),
    );

    return {
      collections: edited,
      items: items.flatMap((item): ItemEdits['items'] => {
        const before = savedItems.find(({ id }) => id === item.id);

        if (!before) {
          return item.base ? [] : [{ ...item, before }];
        }

        const collection = edited.find(({ id }) => id === item.collectionId)!;

        return [
          {
            ...item,
            before,
            // Someone can have saved it while it waits to be hidden.
            ...(item.hidesOnly && {
              slug: before.slug,
              values: convertedValues(
                collection.fields,
                knownFields(collection.before),
                JSON.parse(before.draft),
              ),
            }),
          },
        ];
      }),
    } satisfies ItemEdits;
  });

  /** Refuses items that the project's collections no longer take. */
  const requirePlaces = Effect.fnUntraced(function* ({
    collections,
    items,
  }: ItemEdits) {
    const addresses = yield* readAddresses(collections.map(({ id }) => id));

    for (const { id: collectionId, name, fields } of collections) {
      const its = items.filter((item) => item.collectionId === collectionId);
      const there = addresses.filter(
        (item) => item.collectionId === collectionId,
      );
      const added = its.filter(({ before }) => !before);

      if (there.length + added.length > maximumCollectionItems) {
        return yield* refuse(
          `${name} has up to ${maximumCollectionItems} items, and has ${there.length} already.`,
        );
      }

      for (const item of its) {
        const missing = item.published
          ? missingRequiredFields(fields, item.values)
          : [];

        if (missing.length > 0) {
          return yield* refuse(
            `${itemName(fields, item)} in ${name} has nothing for: ${missing.join(', ')}. Ask your agent to fill it in.`,
          );
        }

        if (
          there.some(({ id, slug }) => slug === item.slug && id !== item.id)
        ) {
          return yield* refuse(
            `Another item of ${name} has the address "${item.slug}" since. Ask your agent to give ${itemName(fields, item)} another one.`,
          );
        }
      }
    }
  });

  /** What saves the changes of items the project has already. */
  const updateItems = Effect.fnUntraced(function* (
    { collections, items }: ItemEdits,
    now: Date,
  ) {
    const rows: object[] = [];

    for (const { id, collectionId, slug, values, published, before } of items) {
      const collection = collections.find((item) => item.id === collectionId);

      if (!before || !collection) {
        continue;
      }

      // Removed fields keep their values, so older releases still read them.
      const kept = (stored: string | null) => ({
        ...Object.fromEntries(
          Object.entries(JSON.parse(stored ?? '{}')).filter(
            ([fieldId]) =>
              !collection.fields.some((field) => field.id === fieldId),
          ),
        ),
        ...values,
      });
      const row = {
        id,
        slug,
        draft: kept(before.draft),
        published: published ? kept(before.published) : null,
      };

      if (
        [row.draft, row.published].some(
          (stored) => JSON.stringify(stored).length > maximumItemValuesSize,
        )
      ) {
        return yield* refuse(
          `${itemName(collection.fields, { slug, values })} holds more than 64 KB. Ask your agent to shorten it.`,
        );
      }

      rows.push(row);
    }

    return parameterChunks(rows).map((chunk) =>
      db
        .update(collectionItems)
        .set({
          slug: sql`change.value ->> '$.slug'`,
          draft: sql`change.value -> '$.draft'`,
          published: sql`CASE json_type(change.value, '$.published') WHEN 'null' THEN NULL ELSE change.value -> '$.published' END`,
          revision: sql`collection_items.revision + 1`,
          publishedRevision: sql`CASE json_type(change.value, '$.published') WHEN 'null' THEN NULL ELSE collection_items.revision + 1 END`,
          publishedAt: sql`CASE json_type(change.value, '$.published') WHEN 'null' THEN NULL ELSE ${now.getTime()} END`,
          updatedAt: now,
        })
        .from(sql`json_each(${JSON.stringify(chunk)}) AS change`)
        .where(
          sql`collection_items.id = change.value ->> '$.id' AND collection_items.environment = 'live'`,
        ),
    );
  });

  /**
   * What saves a draft's items, and what that depends on: all those of new
   * collections, and the chosen ones of others. The person has seen them, so
   * they are published at once. Those of new collections are also copied for
   * designing with.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    /** The new ones. */
    collections: readonly DraftCollection[],
    chosen: ItemEdits,
    /** The IDs of everything that stays in the draft. */
    left: readonly string[],
    now: Date,
  ) {
    const edits = yield* placedItems(chosen, left);
    const added = yield* readItems(draftId, collections);
    const referencesValid = yield* requireReferences(
      projectId,
      draftId,
      [...added, ...edits.items].map(({ collectionId, values }) => ({
        fields: [
          ...[...collections, ...edits.collections].find(
            ({ id }) => id === collectionId,
          )!.fields,
        ],
        values,
      })),
      left,
    );
    yield* requirePlaces(edits);
    const item = (field: string) =>
      sql`json_extract(${draftChanges.document}, ${`$.${field}`})`;
    const newCollections = sql`(SELECT value FROM json_each(${JSON.stringify(collections.map(({ id }) => id))}))`;

    // Copied inside the database, however many items there are.
    function insertItems(environment: ItemEnvironment, which: SQL) {
      const place = sql`(SELECT coalesce(max(position), -1) FROM collection_items AS other WHERE other.collection_id = ${item('collectionId')} AND other.environment = ${environment})`;
      const published = sql`${environment} = 'live' AND coalesce(${item('published')}, 1)`;

      return db.insert(collectionItems).select(
        db
          .select({
            id: draftChanges.resourceId,
            collectionId: sql<string>`${item('collectionId')}`.as(
              'collection_id',
            ),
            applicationId: sql<string>`${projectId}`.as('application_id'),
            environment: sql<ItemEnvironment>`${environment}`.as('environment'),
            slug: sql<string>`${item('slug')}`.as('slug'),
            position:
              sql<number>`${place} + row_number() OVER (PARTITION BY ${item('collectionId')} ORDER BY rowid)`.as(
                'position',
              ),
            draft: sql<string>`${item('values')}`.as('draft'),
            published: sql<
              string | null
            >`CASE WHEN ${published} THEN ${item('values')} END`.as(
              'published',
            ),
            publishedRevision: sql<
              number | null
            >`CASE WHEN ${published} THEN 1 END`.as('published_revision'),
            publishedAt:
              sql<Date | null>`CASE WHEN ${published} THEN ${now.getTime()} END`.as(
                'published_at',
              ),
            revision: sql<number>`1`.as('revision'),
            deletedAt: sql<null>`NULL`.as('deleted_at'),
            // Queries can sort by it, so items keep their order.
            createdAt:
              sql<Date>`${now.getTime()} + row_number() OVER (ORDER BY rowid)`.as(
                'created_at',
              ),
            updatedAt: sql<Date>`${now.getTime()}`.as('updated_at'),
          })
          .from(draftChanges)
          .where(
            and(
              eq(draftChanges.draftId, draftId),
              eq(draftChanges.kind, 'item'),
              sql`${item('base')} IS NULL`,
              which,
            ),
          ),
      );
    }

    const newIds = edits.items.flatMap(({ id, before }) =>
      before ? [] : [id],
    );
    const inNew = sql`${item('collectionId')} IN ${newCollections}`;
    const savedCollectionsSeen = JSON.stringify(
      edits.collections.map(({ id, before }) => ({
        id,
        revision: before.revision,
      })),
    );
    const savedItemsSeen = JSON.stringify(
      edits.items.flatMap(({ before }) =>
        before
          ? [
              {
                id: before.id,
                revision: before.revision,
                publishedRevision: before.publishedRevision,
              },
            ]
          : [],
      ),
    );
    const placed = JSON.stringify(
      edits.items.map(({ id, collectionId, slug }) => ({
        id,
        collectionId,
        slug,
      })),
    );
    const editsValid = sql`NOT EXISTS (SELECT 1 FROM json_each(${savedCollectionsSeen}) seen WHERE NOT EXISTS (SELECT 1 FROM project_collections WHERE id = seen.value ->> '$.id' AND revision = seen.value ->> '$.revision' AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${savedItemsSeen}) seen WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = seen.value ->> '$.id' AND environment = 'live' AND revision = seen.value ->> '$.revision' AND published_revision IS seen.value ->> '$.publishedRevision' AND deleted_at IS NULL)) AND NOT EXISTS (SELECT 1 FROM json_each(${placed}) placed JOIN collection_items other ON other.collection_id = placed.value ->> '$.collectionId' AND other.environment = 'live' AND other.slug = placed.value ->> '$.slug' WHERE other.id <> placed.value ->> '$.id' AND other.deleted_at IS NULL)`;

    return {
      guard: sql`${referencesValid} AND ${editsValid}`,
      statements: [
        ...(yield* updateItems(edits, now)),
        ...(collections.length > 0 || newIds.length > 0
          ? [
              insertItems(
                'live',
                sql`(${inNew} OR ${draftChanges.resourceId} IN (SELECT value FROM json_each(${JSON.stringify(newIds)})))`,
              ),
            ]
          : []),
        ...(collections.length > 0 ? [insertItems('development', inNew)] : []),
      ],
    };
  });

  return {
    open,
    readItems,
    readSaved,
    readStates,
    addItems,
    changeItem,
    readCollection,
    readEdits,
    acceptance,
  };
});

export class DraftItems extends Context.Service<DraftItems>()(
  '@texivora/backend/DraftItems',
  { make: makeDraftItems },
) {
  static layer = Layer.effect(DraftItems, DraftItems.make);
}
