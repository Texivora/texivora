import { draftChanges, projectCollections } from '@texivora/database/schema';
import {
  AppDraftError,
  type CollectionField,
  type CollectionFields,
  CollectionSlugTakenError,
  collectionFields,
  collectionFieldType,
  collectionName,
  collectionSlug,
  dateAutofill,
  freeSlug,
  maximumCollectionFields,
  maximumCollections,
  missingRequiredFields,
  referencedCollections,
  slugFromName,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Collections, type SavedCollection, someExamples } from './collections';
import { Database } from './database';
import {
  convertedValues,
  fillingIn,
  joinedCollections,
  valuesWithoutChanges,
} from './draft-collection-changes';
import { type DraftItem, DraftItems, itemName } from './draft-items';
import {
  changeOf,
  type DraftCollection,
  type DraftContents,
  DraftStore,
  draftUnchanged,
  refuse,
  requireKept,
  roomInDraft,
} from './draft-store';
import { joinedVariables, unreadableVariables } from './draft-variables';
import { parseInput } from './input';
import { Variables } from './variables';

/** How many collections a draft adds and changes. */
const maximumDraftCollections = 10;

/** A new field, as someone writes it. It gets its ID when it is added. */
const newField = z.looseObject({ name: z.string(), type: z.string() });
export const newFields = z.array(newField).min(1).max(maximumCollectionFields);
/** What changes about a field, which `field` names as it is called now. */
const fieldChange = z.strictObject({
  field: z.string(),
  name: z.string().optional(),
  type: collectionFieldType.optional(),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  collectionId: z.uuid().optional(),
  autofill: dateAutofill.nullable().optional(),
});
const fieldNames = z.array(z.string()).min(1).max(maximumCollectionFields);
/** Everything that can change about a collection's fields. */
export const collectionFieldEdits = z.strictObject({
  addFields: newFields.optional(),
  changeFields: z
    .array(fieldChange)
    .min(1)
    .max(maximumCollectionFields)
    .optional(),
  removeFields: fieldNames.optional(),
  fieldOrder: fieldNames.optional(),
});

type FieldEdits = z.infer<typeof collectionFieldEdits>;
type CollectionInput = FieldEdits & {
  name?: string | undefined;
  slug?: string | undefined;
};

/** What is wrong with a list of fields, by their names. */
function fieldProblem(error: z.ZodError, fields: readonly { name: string }[]) {
  return error.issues
    .slice(0, 5)
    .map(({ path: [index, ...rest], message }) =>
      [fields[Number(index)]?.name, rest.join('.'), message]
        .filter(Boolean)
        .join(': '),
    )
    .join('\n');
}

/** Finds fields by their names, whatever the case. */
function namedFields<Field extends { name: string }>(
  fields: readonly Field[],
  names: readonly string[],
) {
  const found: Field[] = [];

  for (const name of names) {
    const field = fields.find(
      (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
    );

    if (!field) {
      return refuse(
        `There is no field "${name}". There are: ${fields.map((item) => item.name).join(', ')}.`,
      );
    }

    found.push(field);
  }

  return Effect.succeed(found);
}

/** A field with its changes. Another type starts without what is its own. */
function changedField(
  field: CollectionField,
  { field: _, type = field.type, ...changes }: z.infer<typeof fieldChange>,
) {
  const { id, name, required } = field;
  const kept = type === field.type ? field : { id, name, required };

  return {
    ...kept,
    ...Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    ),
    ...(changes.autofill === null && { autofill: undefined }),
    type,
    name: changes.name ?? name,
  };
}

/** A collection's fields with what someone changes about them. */
const editedFields = Effect.fnUntraced(function* (
  saved: readonly CollectionField[],
  {
    addFields = [],
    changeFields = [],
    removeFields = [],
    fieldOrder = [],
  }: FieldEdits,
) {
  const removed = yield* namedFields(saved, removeFields);
  const changed = yield* namedFields(
    saved,
    changeFields.map(({ field }) => field),
  );
  const fields = [
    ...saved
      .filter((field) => !removed.includes(field))
      .map((field) => {
        const change = changeFields[changed.indexOf(field)];

        return change ? changedField(field, change) : field;
      }),
    ...addFields.map((field) => ({ ...field, id: crypto.randomUUID() })),
  ];
  const first = yield* namedFields(fields, fieldOrder);
  const ordered = [
    ...new Set([...first, ...fields.filter((field) => !first.includes(field))]),
  ];
  const parsed = collectionFields.safeParse(ordered);

  return parsed.success
    ? parsed.data
    : yield* refuse(fieldProblem(parsed.error, ordered));
});

function storedCollection({ name, slug, fields, base }: DraftCollection) {
  return { name, slug, fields, base };
}

/** A collection the draft does not change yet, as the project has it. */
function unchangedCollection({
  id,
  name,
  slug,
  fields,
  revision,
}: SavedCollection): DraftCollection {
  return { id, name, slug, fields, revision: 0, base: revision };
}

/** What changing a collection empties, or leaves without a value it needs. */
function effectTexts(
  {
    changes,
    required,
  }: Effect.Success<ReturnType<Collections['Service']['fieldEffects']>>,
  items: readonly DraftItem[],
  removed: readonly { id: string }[],
) {
  /** The IDs among those of live items that the draft neither fills nor deletes. */
  function leftEmpty(itemIds: readonly string[], fieldId: string) {
    const filled = fillingIn(itemIds, fieldId, items);

    return itemIds.filter(
      (itemId) =>
        !filled.includes(itemId) && !removed.some(({ id }) => id === itemId),
    );
  }

  return [
    ...changes.flatMap(({ fieldId, name, values, lost }) => {
      const empty = leftEmpty(
        lost.map(({ id }) => id),
        fieldId,
      );
      const examples = someExamples(
        lost.filter(({ id }) => empty.includes(id)),
      );

      return empty.length > 0
        ? [
            `${empty.length} of ${values} live values of ${name} cannot be converted and would be emptied, such as ${examples.map((example) => `"${example}"`).join(', ')}. Fill them in with edit_item.`,
          ]
        : [];
    }),
    ...required.flatMap(({ fieldId, name, itemIds }) => {
      const empty = leftEmpty(itemIds, fieldId).length;

      return empty > 0
        ? [
            `Live items without ${name}, which is required now: ${empty}. Fill it in with edit_item.`,
          ]
        : [];
    }),
  ];
}

/**
 * The collections that agents add to a draft, and those of the project that
 * they change. A draft of a new app only changes its own.
 */
const makeDraftCollections = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const store = yield* DraftStore;
  const variables = yield* Variables;
  const collectionsService = yield* Collections;
  const { open, readItems, readSaved } = yield* DraftItems;
  const { scope, retried } = store;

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

  /** Refuses to take away what a variable of the project or the draft reads. */
  const requireReaders = Effect.fnUntraced(function* (
    projectId: string,
    drafted: DraftContents,
    before: readonly QueryCollection[],
    after: readonly QueryCollection[],
  ) {
    const { variables: saved } = yield* variables.currentVariables(projectId);
    const all = joinedVariables(
      saved.variables,
      drafted.variables,
      drafted.removed,
    );
    const broken = unreadableVariables(all, before);
    const names = unreadableVariables(all, after)
      .filter((item) => !broken.includes(item))
      .map(({ name }) => name);

    if (names.length > 0) {
      return yield* refuse(
        `These variables read something that would no longer be there: ${names.join(', ')}. Change them first.`,
      );
    }
  });

  /** Whether no other collection of the draft has the address. */
  function collectionSlugFree(draftId: string, id: string, slug: string) {
    return sql`NOT EXISTS (SELECT 1 FROM ${draftChanges} WHERE draft_id = ${draftId} AND kind = 'collection' AND resource_id <> ${id} AND document ->> '$.slug' = ${slug})`;
  }

  /** Writes other values into items that the draft has. */
  function writeValues(
    draftId: string,
    items: readonly DraftItem[],
  ): BatchItem<'sqlite'>[] {
    return items.length > 0
      ? [
          db
            .update(draftChanges)
            .set({
              revision: sql`draft_changes.revision + 1`,
              document: sql`json_set(draft_changes.document, '$.values', change.value -> '$.values')`,
            })
            .from(
              sql`json_each(${JSON.stringify(items.map(({ id, values }) => ({ id, values })))}) AS change`,
            )
            .where(
              sql`draft_changes.draft_id = ${draftId} AND draft_changes.kind = 'item' AND draft_changes.resource_id = change.value ->> '$.id'`,
            ),
        ]
      : [];
  }

  const addCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    input: {
      name: string;
      slug?: string | undefined;
      fields: z.infer<typeof newFields>;
    },
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const id = crypto.randomUUID();

    return yield* retried(
      Effect.gen(function* () {
        const { draft, backendId, collections, saved } = yield* open(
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
        const fields = yield* editedFields([], { addFields: input.fields });
        yield* requireTargets(id, fields, collections);
        const taken = new Set(
          [...collections, ...saved].map((item) => item.slug),
        );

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

  /**
   * Changes a collection's name, address or fields, and with them the items
   * that the draft has for it. The first change to one the project has
   * already takes it into the draft.
   */
  const changeCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
    { name, slug, ...edits }: CollectionInput,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections, saved } = yield* open(
          projectId,
          draftId,
        );
        yield* requireKept(draft, collectionId);
        const before = saved.find(({ id }) => id === collectionId);
        const own = drafted.collections.find(({ id }) => id === collectionId);
        const isThere = own?.base === undefined || before !== undefined;
        const current =
          own ?? (draft.edits && before && unchangedCollection(before));

        if (!current || !isThere) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collection' }),
          );
        }

        if (!own && draft.collections.length >= maximumDraftCollections) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collections' }),
          );
        }

        const changed = {
          ...current,
          name: name ?? current.name,
          slug: slug ?? current.slug,
          fields: yield* editedFields(current.fields, edits),
        };
        const { fields } = changed;
        yield* requireTargets(collectionId, fields, collections);

        // An address the draft takes from another collection stays taken: the
        // person can accept one and leave the other out.
        if (
          [...collections, ...saved].some(
            (item) => item.slug === changed.slug && item.id !== collectionId,
          )
        ) {
          return yield* Effect.fail(new CollectionSlugTakenError(undefined));
        }

        yield* requireReaders(
          projectId,
          drafted,
          collections,
          collections.map((item) =>
            item.id === collectionId ? changed : item,
          ),
        );
        const items = yield* readItems(draftId, [current]);
        const converted = items.map((item) => ({
          ...item,
          values: convertedValues(fields, current.fields, item.values),
        }));
        const incomplete = converted.find(
          (item) =>
            item.published && missingRequiredFields(fields, item.values).length,
        );

        if (incomplete) {
          return yield* refuse(
            `${itemName(fields, incomplete)} in this draft would miss a required field: ${missingRequiredFields(fields, incomplete.values).join(', ')}. Fill it in first, and then make the field required.`,
          );
        }

        const others = writeValues(
          draftId,
          converted.filter(
            ({ values }, index) =>
              JSON.stringify(values) !== JSON.stringify(items[index]!.values),
          ),
        );
        // Adding fields asks nothing of what else is in the draft.
        const onlyAdds = current.fields.every((field) =>
          fields.some((item) => JSON.stringify(item) === JSON.stringify(field)),
        );
        const guard = sql`${collectionSlugFree(draftId, collectionId, changed.slug)} AND ${onlyAdds ? sql`TRUE` : draftUnchanged(draft)}`;
        const effects = before
          ? effectTexts(
              yield* collectionsService.fieldEffects(before, fields),
              converted,
              draft.removed,
            )
          : [];

        if (!own) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'collection',
              id: collectionId,
              document: storedCollection(changed),
            },
            sql`${guard} AND ${roomInDraft(draftId, 'collection', maximumDraftCollections)}`,
            others,
          );

          return { ...changed, revision: 1, effects };
        }

        const revision = yield* store.updateChange(
          projectId,
          draftId,
          'collection',
          own,
          storedCollection(changed),
          guard,
          others,
        );

        return { ...changed, revision, effects };
      }),
    );
  });

  /**
   * Takes a collection out of a draft with its items. One that the project
   * has only loses its changes, and its items stay, once nothing in the draft
   * uses what is new in it.
   */
  const removeCollection = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    collectionId: string,
  ) {
    yield* store.requireAgent;
    yield* scope(projectId);
    const { drafted, saved } = yield* open(projectId, draftId);
    const own = drafted.collections.find(({ id }) => id === collectionId);

    if (!own?.base || !saved.some(({ id }) => id === collectionId)) {
      return yield* store.removeChange(
        projectId,
        draftId,
        'collection',
        collectionId,
      );
    }

    return yield* retried(
      Effect.gen(function* () {
        const { draft, drafted, collections, saved } = yield* open(
          projectId,
          draftId,
        );
        const changed = drafted.collections.find(
          ({ id }) => id === collectionId,
        );
        const before = saved.find(({ id }) => id === collectionId);

        if (!changed || !before) {
          return yield* Effect.fail(
            new AppDraftError({ reason: 'collection' }),
          );
        }

        yield* requireReaders(
          projectId,
          drafted,
          collections,
          collections.map((item) => (item.id === collectionId ? before : item)),
        );
        const items = yield* readItems(draftId, [changed]);
        const stored = yield* readSaved(
          projectId,
          items.map(({ id }) => id),
        );
        const restored = items.map((item) => ({
          item,
          ...valuesWithoutChanges(
            item.values,
            JSON.parse(stored.find(({ id }) => id === item.id)?.draft ?? '{}'),
            changed.fields,
            before.fields,
          ),
        }));
        const needing = restored.find(({ lost }) => lost.length > 0);

        if (needing) {
          return yield* refuse(
            `${itemName(changed.fields, needing.item)} fills in ${needing.lost.map(({ name }) => name).join(', ')}, which would no longer be there. Empty that first.`,
          );
        }

        yield* store.writeDraft(projectId, draftId, draftUnchanged(draft), [
          db
            .delete(draftChanges)
            .where(changeOf(draftId, 'collection', collectionId)),
          ...writeValues(
            draftId,
            restored.map(({ item, values }) => ({ ...item, values })),
          ),
        ]);
      }),
    );
  });

  /**
   * What saves the new and changed collections of a draft that a person
   * accepts, and what that depends on.
   */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    collections: readonly DraftCollection[],
    {
      backendId,
      saved,
    }: { backendId: string | null; saved: readonly SavedCollection[] },
    now: Date,
  ) {
    const added = collections.filter(({ base }) => base === undefined);
    const all = joinedCollections(saved, collections);

    if (collections.length === 0) {
      return { guard: sql`TRUE`, statements: [] };
    }

    if (!backendId) {
      return yield* Effect.fail(new AppDraftError({ reason: 'backend' }));
    }

    if (added.length > 0 && all.length > maximumCollections) {
      return yield* refuse(
        `A project has up to ${maximumCollections} collections, and this app would add ${added.length}.`,
      );
    }

    const taken = collections.filter(({ id, slug }) =>
      all.some((item) => item.slug === slug && item.id !== id),
    );

    if (taken.length > 0) {
      return yield* refuse(
        `The project has a collection at the same address since: ${taken.map(({ slug }) => slug).join(', ')}. Ask your agent to give the one in the draft another address.`,
      );
    }

    for (const { id, fields } of collections) {
      yield* requireTargets(id, fields, all);
    }

    const changes = yield* Effect.forEach(
      collections.flatMap((collection) => {
        const before = saved.find(({ id }) => id === collection.id);

        return before ? [{ before, collection }] : [];
      }),
      ({ before, collection }) =>
        collectionsService.collectionChange(before, collection, now),
    );
    const placed = JSON.stringify(
      collections.map(({ id, slug }) => ({ id, slug })),
    );

    return {
      guard: sql`${sql.join(
        [
          sql`EXISTS (SELECT 1 FROM project_parts WHERE id = ${backendId} AND application_id = ${projectId} AND kind = 'backend' AND archived_at IS NULL)`,
          sql`NOT EXISTS (SELECT 1 FROM json_each(${placed}) placed JOIN project_collections other ON other.slug = placed.value ->> '$.slug' WHERE other.application_id = ${projectId} AND other.id <> placed.value ->> '$.id' AND other.deleted_at IS NULL)`,
          sql`(SELECT count(*) FROM project_collections WHERE application_id = ${projectId} AND deleted_at IS NULL) <= ${maximumCollections - added.length}`,
          ...changes.map(({ guard }) => guard),
        ],
        sql` AND `,
      )}`,
      statements: [
        ...(added.length > 0
          ? [
              db.insert(projectCollections).values(
                added.map(({ id, name, slug, fields }, index) => ({
                  id,
                  applicationId: projectId,
                  partId: backendId,
                  name,
                  slug,
                  fields: JSON.stringify(fields),
                  // Collections list in the order they were made.
                  createdAt: new Date(now.getTime() + index),
                })),
              ),
            ]
          : []),
        ...changes.flatMap(({ update, conversions }) => [
          update,
          ...conversions,
        ]),
      ],
    };
  });

  return { addCollection, changeCollection, removeCollection, acceptance };
});

export class DraftCollections extends Context.Service<DraftCollections>()(
  '@texivora/backend/DraftCollections',
  { make: makeDraftCollections },
) {
  static layer = Layer.effect(DraftCollections, DraftCollections.make);
}
