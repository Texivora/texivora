import {
  collectionItems,
  draftChanges,
  projectCollections,
} from '@texivora/database/schema';
import {
  AppDraftError,
  autofilledValues,
  type CollectionField,
  type CollectionFields,
  CollectionSlugTakenError,
  collectionFields,
  collectionName,
  collectionSlug,
  freeSlug,
  type ItemEnvironment,
  type ItemValues,
  itemReferences,
  itemSlugBase,
  itemValues,
  maximumCollections,
  maximumItemValuesSize,
  PageEditError,
  referencedCollections,
  slugFromName,
  type Variable,
  variableInput,
  variableReaches,
  variableSource,
  variablesDocument,
} from '@texivora/kernel';
import {
  describeQuery,
  parseQuery,
  type QueryCollection,
  readStoredQuery,
} from '@texivora/queries';
import { and, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Database } from './database';
import { joinedComponents } from './draft-components';
import {
  type Draft,
  type DraftCollection,
  type DraftContents,
  type DraftPage,
  DraftStore,
  type DraftVariable,
  roomInDraft,
} from './draft-store';
import {
  joinedVariables,
  ownColumns,
  shownColumns,
  variableColumns,
  variableVersion,
} from './draft-variables';
import { parseInput } from './input';
import { savedComponents } from './saved-components';
import { appPages, savedPages } from './saved-pages';
import { Variables, writeVariables } from './variables';

/** How many collections of its own an app has while it is a draft. */
const maximumDraftCollections = 10;
/** How many items those have together. */
const maximumDraftItems = 200;
/**
 * How many variables of its own an app has while it is a draft. Its preview runs
 * a query for each, and Cloudflare allows about 50 in one request.
 */
const maximumDraftVariables = 20;
/** The most text of new items that one statement takes. */
const maximumNewItemsSize = 1_000_000;

/** A new field, as someone writes it. It gets its ID when it is added. */
export const newField = z.looseObject({ name: z.string(), type: z.string() });
export const newFields = z.array(newField).min(1).max(30);
/** An item's values by the names of its fields. A null empties one. */
export const namedValues = z.record(z.string(), z.unknown());
export const newItems = z
  .array(
    z.strictObject({
      values: namedValues,
      slug: collectionSlug.optional(),
    }),
  )
  .min(1)
  .max(50);
const [, fixedSource, parameterSource] = variableSource.options;
/** Where a variable's data comes from, with a query as text. */
export const writtenSource = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('query'),
    sql: z.string().max(20_000),
    inputs: z.record(z.string(), variableInput).default({}),
  }),
  fixedSource,
  parameterSource,
]);

type NewField = z.infer<typeof newField>;
type NewItem = z.infer<typeof newItems>[number];
type VariableInput = {
  name?: string | undefined;
  source?: z.infer<typeof writtenSource> | undefined;
};
type CollectionInput = {
  name?: string | undefined;
  slug?: string | undefined;
  /** Fields to add after the ones it has. */
  fields?: readonly NewField[] | undefined;
};
type DraftItem = {
  id: string;
  revision: number;
  collectionId: string;
  slug: string;
  values: ItemValues;
};

const storedItem = z.strictObject({
  collectionId: z.uuid(),
  slug: collectionSlug,
  values: z.record(z.string(), z.unknown()),
});

function refuse(problem: string) {
  return Effect.fail(new PageEditError({ problem }));
}

/** What is wrong with a list of fields, by their names. */
function fieldProblem(error: z.ZodError, fields: readonly NewField[]) {
  return error.issues
    .slice(0, 5)
    .map(({ path: [index, ...rest], message }) =>
      [fields[Number(index)]?.name, rest.join('.'), message]
        .filter(Boolean)
        .join(': '),
    )
    .join('\n');
}

/** The fields a collection has with new ones after them. */
function withFields(
  saved: readonly CollectionField[],
  added: readonly NewField[],
) {
  const fields = [
    ...saved,
    ...added.map((field) => ({ ...field, id: crypto.randomUUID() })),
  ];
  const parsed = collectionFields.safeParse(fields);

  return parsed.success
    ? Effect.succeed(parsed.data)
    : refuse(fieldProblem(parsed.error, fields));
}

/** An item's values with those someone wrote by the names of its fields. */
function writtenValues(
  fields: CollectionFields,
  saved: ItemValues,
  written: Record<string, unknown>,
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

  const parsed = itemValues(fields, { complete: true }).safeParse(values);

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

/** The IDs among what items point at that neither project nor draft has. */
function missingReferences(
  projectId: string,
  draftId: string,
  references: ReturnType<typeof itemReferences>,
) {
  const { assetIds, pageIds, items } = references;
  const drafted = (kind: 'page' | 'item' | 'image') =>
    sql`SELECT 1 FROM draft_changes WHERE draft_id = ${draftId} AND kind = ${kind}`;

  return sql`SELECT target.value AS id FROM json_each(${JSON.stringify(assetIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_assets WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL) AND NOT EXISTS (${drafted('image')} AND resource_id = target.value) UNION ALL SELECT target.value FROM json_each(${JSON.stringify(pageIds)}) target WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL) AND NOT EXISTS (${drafted('page')} AND resource_id = target.value) UNION ALL SELECT target.value ->> '$.itemId' FROM json_each(${JSON.stringify(items)}) target WHERE NOT EXISTS (SELECT 1 FROM collection_items WHERE id = target.value ->> '$.itemId' AND collection_id = target.value ->> '$.collectionId' AND environment = 'live' AND application_id = ${projectId} AND deleted_at IS NULL) AND NOT EXISTS (${drafted('item')} AND resource_id = target.value ->> '$.itemId' AND document ->> '$.collectionId' = target.value ->> '$.collectionId')`;
}

/** What several items point at, together. */
function allReferences(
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

function storedCollection({ name, slug, fields }: DraftCollection) {
  return { name, slug, fields };
}

function storedVariable({
  id: _,
  revision: __,
  scope: ___,
  ...item
}: DraftVariable) {
  return item;
}

/**
 * The collections, items and variables that agents add to a draft of an app.
 * A draft can read those of the project, and changes only its own.
 */
const makeDraftData = Effect.gen(function* () {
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
    const { backendId, collections } = yield* variables.backendCollections(
      projectId,
      drafted,
    );

    return { draft, drafted, backendId, collections };
  });

  /** Refuses fields that point at a collection there is not. */
  const requireTargets = Effect.fnUntraced(function* (
    collectionId: string,
    fields: CollectionFields,
    collections: readonly QueryCollection[],
  ) {
    const missing = referencedCollections(collectionId, fields).filter(
      (id) => !collections.some((item) => item.id === id),
    );

    if (missing.length > 0) {
      return yield* refuse(
        `There is no collection with this ID to refer to: ${missing.join(', ')}.`,
      );
    }
  });

  /** Whether no other collection of the draft has the address. */
  function collectionSlugFree(draftId: string, id: string, slug: string) {
    return sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'collection' AND resource_id <> ${id} AND document ->> '$.slug' = ${slug})`;
  }

  const addCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: { name: string; slug?: string | undefined; fields: NewField[] },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const id = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const { draft, backendId, collections } = yield* open(
          projectId,
          draftId,
        );

        if (!backendId) {
          return yield* Effect.fail(new AppDraftError({ reason: 'backend' }));
        }

        if (draft.collections.length >= maximumDraftCollections) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collections' }),
          );
        }

        const name = yield* parseInput(collectionName, input.name);
        const fields = yield* withFields([], input.fields);
        yield* requireTargets(id, fields, collections);
        const taken = new Set(collections.map((item) => item.slug));

        if (input.slug && taken.has(input.slug)) {
          return yield* Effect.fail(new CollectionSlugTakenError(undefined));
        }

        const slug = input.slug ?? freeSlug(slugFromName(name), taken);
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'collection', id, document: { name, slug, fields } },
          sql`${roomInDraft(draftId, 'collection', maximumDraftCollections)} AND ${collectionSlugFree(draftId, id, slug)}`,
        );

        return { id, revision: 1, name, slug, fields };
      }),
    );
  });

  /** Changes a collection's name or address, or adds fields to it. */
  const changeCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
    input: CollectionInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { drafted, collections } = yield* open(projectId, draftId);
        const saved = drafted.collections.find(({ id }) => id === collectionId);

        if (!saved) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collection' }),
          );
        }

        const { name = saved.name, slug = saved.slug } = input;
        const fields = yield* withFields(saved.fields, input.fields ?? []);
        yield* requireTargets(collectionId, fields, collections);

        if (
          collections.some(
            (item) => item.slug === slug && item.id !== collectionId,
          )
        ) {
          return yield* Effect.fail(new CollectionSlugTakenError(undefined));
        }

        const required = fields
          .slice(saved.fields.length)
          .filter((field) => field.required);

        if (
          required.length > 0 &&
          (yield* readItems(draftId, [saved])).length > 0
        ) {
          return yield* refuse(
            `The collection has items already, which would miss a required field: ${required.map((field) => field.name).join(', ')}. Add it without required.`,
          );
        }

        const changed = { ...saved, name, slug, fields };
        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'collection',
          saved,
          storedCollection(changed),
          collectionSlugFree(draftId, collectionId, slug),
        );

        return { ...changed, revision };
      }),
    );
  });

  /** The items of some collections in the order they were added. */
  const readItems = Effect.fnUntraced(function* (
    draftId: string,
    collections: readonly DraftCollection[],
  ) {
    const rows = yield* store.readDocuments(draftId, ['item']);
    const fields = new Map(collections.map((item) => [item.id, item.fields]));
    const items: DraftItem[] = [];

    for (const { id, revision, document } of rows) {
      const item = yield* parseInput(storedItem, JSON.parse(document));
      const itsFields = fields.get(item.collectionId);

      if (itsFields) {
        items.push({
          ...item,
          id,
          revision,
          values: itemValues(itsFields).parse(item.values),
        });
      }
    }

    return items;
  });

  const requireReferences = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    items: readonly { fields: CollectionFields; values: ItemValues }[],
  ) {
    const missing = missingReferences(projectId, draftId, allReferences(items));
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
        const { draft, drafted } = yield* open(projectId, draftId);
        const collection = drafted.collections.find(
          ({ id }) => id === collectionId,
        );

        if (!collection) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collection' }),
          );
        }

        if (draft.items.length + input.length > maximumDraftItems) {
          return yield* Effect.fail(new AppDraftError({ reason: 'items' }));
        }

        const { fields } = collection;
        const today = new Date().toISOString().slice(0, 10);
        const taken = new Set(
          (yield* readItems(draftId, [collection])).map(({ slug }) => slug),
        );
        const items: DraftItem[] = [];

        for (const { values: written, slug: chosen } of input) {
          const values = yield* writtenValues(fields, {}, written);

          if (chosen && taken.has(chosen)) {
            return yield* refuse(
              `Another item already has the address "${chosen}".`,
            );
          }

          const slug = chosen ?? freeSlug(itemSlugBase(fields, values), taken);
          taken.add(slug);
          items.push({
            id: crypto.randomUUID(),
            revision: 1,
            collectionId,
            slug,
            // It is published as soon as the person accepts it.
            values: autofilledValues(
              fields,
              autofilledValues(fields, values, 'created', today),
              'published',
              today,
            ),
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
        yield* store.writeDraft(
          projectId,
          draftId,
          sql`${roomInDraft(draftId, 'item', maximumDraftItems, items.length)} AND ${referencesValid} AND EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'collection' AND resource_id = ${collectionId} AND revision = ${collection.revision}) AND NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'item' AND document ->> '$.collectionId' = ${collectionId} AND document ->> '$.slug' IN (SELECT value ->> '$.document.slug' FROM json_each(${rows})))`,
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

  /** Changes the values an item is given, and keeps the others. */
  const changeItem = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    itemId: string,
    input: {
      values?: Record<string, unknown> | undefined;
      slug?: string | undefined;
    },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { drafted } = yield* open(projectId, draftId);
        const [row] = yield* store.readDocuments(draftId, ['item'], itemId);
        const place = row && storedItem.parse(JSON.parse(row.document));
        const collection = drafted.collections.find(
          ({ id }) => id === place?.collectionId,
        );

        if (!collection) {
          return yield* Effect.fail(new AppDraftError({ reason: 'item' }));
        }

        const { fields } = collection;
        const items = yield* readItems(draftId, [collection]);
        const saved = items.find(({ id }) => id === itemId)!;
        const { slug = saved.slug } = input;

        if (items.some((item) => item.slug === slug && item.id !== itemId)) {
          return yield* refuse(
            `Another item already has the address "${slug}".`,
          );
        }

        const values = yield* writtenValues(
          fields,
          saved.values,
          input.values ?? {},
        );
        const referencesValid = yield* requireReferences(projectId, draftId, [
          { fields, values },
        ]);
        const { collectionId } = saved;
        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'item',
          saved,
          { collectionId, slug, values },
          sql`${referencesValid} AND NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'item' AND resource_id <> ${itemId} AND document ->> '$.collectionId' = ${collectionId} AND document ->> '$.slug' = ${slug})`,
        );

        return { ...saved, slug, values, revision };
      }),
    );
  });

  /** What a variable reads, checked against what the draft can read. */
  const checkedSource = Effect.fnUntraced(function* (
    source: z.infer<typeof writtenSource>,
    collections: readonly QueryCollection[],
  ) {
    if (source.type !== 'query') {
      return source;
    }

    const { query: parsed, problem } = parseQuery(source.sql, collections);

    if (!parsed) {
      return yield* refuse(
        `The query cannot be read: ${problem.message} It is about: ${source.sql.slice(problem.from, problem.to) || 'the whole query'}`,
      );
    }

    const { parameters } = describeQuery(parsed, collections);
    const unknown = Object.keys(source.inputs).filter(
      (name) => !parameters.some((parameter) => parameter.name === name),
    );

    if (unknown.length > 0) {
      return yield* refuse(
        `The query has no parameter for this input: ${unknown.join(', ')}.`,
      );
    }

    return { type: 'query' as const, query: parsed, inputs: source.inputs };
  });

  /** A variable with its changes, once the project could take it. */
  const checkedVariable = Effect.fnUntraced(function* (
    projectId: string,
    drafted: DraftContents,
    { revision, base, ...item }: DraftVariable,
  ) {
    const { variables: saved } = yield* variables.currentVariables(projectId);
    const others = joinedVariables(
      saved.variables,
      drafted.variables.filter(({ id }) => id !== item.id),
    ).filter(({ id }) => id !== item.id);
    const parsed = variablesDocument.safeParse({
      ...saved,
      variables: [...others, item],
    });

    if (!parsed.success) {
      return yield* refuse(
        parsed.error.issues
          .slice(0, 5)
          .map(({ message }) => message)
          .join('\n'),
      );
    }

    return { ...parsed.data.variables.at(-1)!, revision, base };
  });

  /**
   * What the project's pages, with those of a draft in place, show that only
   * the first of two versions of a variable has. It answers for several
   * variables at once, so the pages are read once.
   */
  const columnsOnlyIn = Effect.fnUntraced(
    function* (
      projectId: string,
      changes: readonly (readonly [Variable, Variable])[],
      drafted: DraftContents,
      pages: readonly DraftPage[],
    ) {
      if (changes.length === 0) {
        return [];
      }

      const { collections } = yield* variables.backendCollections(
        projectId,
        drafted,
      );
      const columns = changes.map((versions) =>
        ownColumns(versions, collections),
      );

      if (columns.every((own) => own.length === 0)) {
        return changes.map(() => []);
      }

      const { components } = yield* savedComponents(projectId);
      const saved = yield* savedPages(projectId, sql`TRUE`);
      const joined = joinedComponents(
        components.components,
        drafted.components,
      );

      const shown = [
        ...saved
          .filter(({ pageId }) => !pages.some(({ id }) => id === pageId))
          .map(({ page, document }) => ({ name: page, document })),
        ...pages,
        ...joined.map(({ name, design }) => ({ name, document: design })),
      ];

      return changes.map(([{ id }], index) =>
        shownColumns(id, columns[index]!, shown, joined),
      );
    },
    Effect.provideService(Database, database),
  );

  /** Refuses to take a column away that pages of the project show. */
  const requireColumns = Effect.fnUntraced(function* (
    projectId: string,
    versions: readonly [Variable, Variable],
    drafted: DraftContents,
    pages: readonly DraftPage[],
  ) {
    const [lost = []] = yield* columnsOnlyIn(
      projectId,
      [versions],
      drafted,
      pages,
    );

    if (lost.length > 0) {
      return yield* refuse(
        `${versions[0].name} would no longer have what others show of it: ${lost.map(({ page, column }) => `${column} on ${page}`).join(', ')}. Change those first.`,
      );
    }
  });

  /** Whether an app, or a page of it, is offered a variable. */
  const reachesApp = Effect.fnUntraced(
    function* (projectId: string, partId: string, item: Variable) {
      const pages =
        item.scope.pages.length > 0 ? yield* appPages(projectId, partId) : [];

      return [{ id: partId }, ...pages].some(({ id }) =>
        variableReaches(item, { id, partId }),
      );
    },
    Effect.provideService(Database, database),
  );

  /** A variable the draft does not change yet, as the project has it now. */
  const savedVariable = Effect.fnUntraced(function* (
    projectId: string,
    { app, edits }: Draft,
    variableId: string,
  ) {
    const { variables: saved } = yield* variables.currentVariables(projectId);
    const item = saved.variables.find(({ id }) => id === variableId);

    if (!edits || !item || !(yield* reachesApp(projectId, app.id, item))) {
      return yield* Effect.fail(new AppDraftError({ reason: 'variable' }));
    }

    return {
      ...item,
      revision: 0,
      base: variableVersion(item),
    } satisfies DraftVariable;
  });

  const addVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: { name: string; source: z.infer<typeof writtenSource> },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const id = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections } = yield* open(projectId, draftId);

        if (draft.variables.length >= maximumDraftVariables) {
          return yield* Effect.fail(new AppDraftError({ reason: 'variables' }));
        }

        const item = yield* checkedVariable(projectId, drafted, {
          id,
          revision: 1,
          name: input.name,
          source: (yield* checkedSource(
            input.source,
            collections,
          )) as DraftVariable['source'],
          scope: { project: false, apps: [draft.app.id], pages: [] },
          loading: 'automatic',
        });
        yield* store.insertChange(
          projectId,
          draftId,
          { kind: 'variable', id, document: storedVariable(item) },
          roomInDraft(draftId, 'variable', maximumDraftVariables),
        );

        return { ...item, columns: variableColumns(item, collections) };
      }),
    );
  });

  /**
   * Changes a variable. The first change to one the project has already takes
   * it into the draft.
   */
  const changeVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    variableId: string,
    input: VariableInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections } = yield* open(projectId, draftId);
        const own = drafted.variables.find(({ id }) => id === variableId);

        if (!own && draft.variables.length >= maximumDraftVariables) {
          return yield* Effect.fail(new AppDraftError({ reason: 'variables' }));
        }

        const saved =
          own ?? (yield* savedVariable(projectId, draft, variableId));
        const item = yield* checkedVariable(projectId, drafted, {
          ...saved,
          name: input.name ?? saved.name,
          source: input.source
            ? ((yield* checkedSource(
                input.source,
                collections,
              )) as DraftVariable['source'])
            : saved.source,
        });
        yield* requireColumns(
          projectId,
          [saved, item],
          drafted,
          yield* store.readPages(draftId),
        );
        const columns = variableColumns(item, collections);

        if (!own) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'variable',
              id: variableId,
              document: storedVariable(item),
            },
            roomInDraft(draftId, 'variable', maximumDraftVariables),
          );

          return { ...item, revision: 1, columns };
        }

        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'variable',
          saved,
          storedVariable(item),
        );

        return {
          ...item,
          revision,
          columns,
        };
      }),
    );
  });

  /**
   * Takes a variable out of a draft. One that the project has only loses its
   * changes, once nothing in the draft shows what is new in it.
   */
  const removeVariable = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    variableId: string,
  ) {
    const { drafted } = yield* open(projectId, draftId);
    const changed = drafted.variables.find(({ id }) => id === variableId);
    const { variables: joined } = yield* variables.currentVariables(projectId);
    const saved = joined.variables.find(({ id }) => id === variableId);

    if (changed && saved) {
      yield* requireColumns(
        projectId,
        [changed, saved],
        drafted,
        yield* store.readPages(draftId),
      );
    }

    return yield* store.removeChange(
      projectId,
      draftId,
      'variable',
      variableId,
    );
  });

  /** A collection of the draft with all of its items. */
  const readCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
  ) {
    yield* scope(projectId);
    const { drafted } = yield* open(projectId, draftId);
    const collection = drafted.collections.find(
      ({ id }) => id === collectionId,
    );

    if (!collection) {
      return yield* Effect.fail(new AppDraftError({ reason: 'collection' }));
    }

    return { ...collection, items: yield* readItems(draftId, [collection]) };
  });

  /**
   * What adds the draft's data to the project along with its app, and what
   * that depends on. Items are published at once, since the person has seen
   * them, and copied for designing with.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    drafted: DraftContents,
    now: Date,
    actorId: string,
  ) {
    const { backendId, collections: saved } =
      yield* variables.backendCollections(projectId);
    const { collections } = drafted;
    const all = [...saved, ...collections];

    if (collections.length > 0 && !backendId) {
      return yield* Effect.fail(new AppDraftError({ reason: 'backend' }));
    }

    if (collections.length > 0 && all.length > maximumCollections) {
      return yield* refuse(
        `A project has up to ${maximumCollections} collections, and this app would add ${collections.length}.`,
      );
    }

    const taken = collections.filter(({ slug }) =>
      saved.some((item) => item.slug === slug),
    );

    if (taken.length > 0) {
      return yield* refuse(
        `The project has a collection at the same address since: ${taken.map(({ slug }) => slug).join(', ')}. Ask your agent to give the one in the draft another address.`,
      );
    }

    for (const collection of collections) {
      yield* requireTargets(collection.id, collection.fields, all);
    }

    const items = (yield* readItems(draftId, collections)).map(
      ({ collectionId, values }) => ({
        fields: collections.find(({ id }) => id === collectionId)!.fields,
        values,
      }),
    );
    const broken = drafted.variables.filter(
      ({ source }) =>
        source.type === 'query' && !readStoredQuery(source.query, all).query,
    );

    if (broken.length > 0) {
      return yield* refuse(
        `The project no longer has what these variables read: ${broken.map(({ name }) => name).join(', ')}.`,
      );
    }

    const referencesValid = yield* requireReferences(projectId, draftId, items);
    const current = yield* variables.currentVariables(projectId);
    const slugs = JSON.stringify(collections.map(({ slug }) => slug));
    const item = (field: string) =>
      sql<string>`json_extract(${draftChanges.document}, ${`$.${field}`})`;

    // Copied inside the database, however many items there are.
    function insertItems(environment: ItemEnvironment) {
      const live = environment === 'live';

      return db.insert(collectionItems).select(
        db
          .select({
            id: draftChanges.resourceId,
            collectionId: item('collectionId').as('collection_id'),
            applicationId: sql<string>`${projectId}`.as('application_id'),
            environment: sql<ItemEnvironment>`${environment}`.as('environment'),
            slug: item('slug').as('slug'),
            position:
              sql<number>`row_number() OVER (PARTITION BY ${item('collectionId')} ORDER BY rowid) - 1`.as(
                'position',
              ),
            draft: item('values').as('draft'),
            published: (live ? item('values') : sql<null>`NULL`).as(
              'published',
            ),
            publishedRevision: sql<number | null>`${live ? 1 : null}`.as(
              'published_revision',
            ),
            publishedAt: sql<Date | null>`${live ? now.getTime() : null}`.as(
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
            ),
          ),
      );
    }

    const variablesUnchanged = sql`coalesce((SELECT revision FROM project_variables WHERE application_id = ${projectId}), 0) = ${current.revision}`;

    return {
      guard:
        collections.length > 0
          ? sql`${variablesUnchanged} AND EXISTS (SELECT 1 FROM project_parts WHERE id = ${backendId} AND application_id = ${projectId} AND kind = 'backend' AND archived_at IS NULL) AND NOT EXISTS (SELECT 1 FROM project_collections WHERE application_id = ${projectId} AND deleted_at IS NULL AND slug IN (SELECT value FROM json_each(${slugs}))) AND (SELECT count(*) FROM project_collections WHERE application_id = ${projectId} AND deleted_at IS NULL) <= ${maximumCollections - collections.length} AND ${referencesValid}`
          : variablesUnchanged,
      statements: [
        ...(collections.length > 0
          ? [
              db.insert(projectCollections).values(
                collections.map(({ id, name, slug, fields }, index) => ({
                  id,
                  applicationId: projectId,
                  partId: backendId!,
                  name,
                  slug,
                  fields: JSON.stringify(fields),
                  // Collections list in the order they were made.
                  createdAt: new Date(now.getTime() + index),
                })),
              ),
              insertItems('live'),
              insertItems('development'),
            ]
          : []),
        ...(drafted.variables.length > 0
          ? writeVariables(db, {
              projectId,
              revision: current.revision + 1,
              variables: yield* parseInput(variablesDocument, {
                ...current.variables,
                variables: joinedVariables(
                  current.variables.variables,
                  drafted.variables,
                ),
              }),
              actorId,
              updatedAt: now,
            })
          : []),
      ],
    };
  });

  return {
    addCollection,
    changeCollection,
    readCollection,
    addItems,
    changeItem,
    addVariable,
    changeVariable,
    removeVariable,
    columnsOnlyIn,
    acceptance,
  };
});

export class DraftData extends Context.Service<DraftData>()(
  '@texivora/backend/DraftData',
  { make: makeDraftData },
) {
  static layer = Layer.effect(DraftData, DraftData.make);
}
