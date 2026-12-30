import type { Database } from '@texivora/database';
import { collectionItems } from '@texivora/database/schema';
import {
  type CollectionField,
  type CollectionFields,
  changedFields,
  convertItemValue,
  type ItemEnvironment,
  type ItemValue,
  type RetiredCollectionFields,
} from '@texivora/kernel';
import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';

/** The fields a collection's stored values were written for, removed ones too. */
export function knownFields({
  fields,
  retiredFields,
}: {
  fields: CollectionFields;
  retiredFields: RetiredCollectionFields;
}) {
  return [...fields, ...retiredFields.map(({ field }) => field)];
}

/** Where a field's value sits in an item's stored values. */
export function valuePath(fieldId: string) {
  return `$."${fieldId}"`;
}

/** One field's stored value in an item's values as JSON, if it has one. */
export function storedValue(values: string | null, fieldId: string): unknown {
  if (values === null) {
    return undefined;
  }

  return (JSON.parse(values) as Record<string, unknown>)[fieldId] ?? undefined;
}

/**
 * What a stored value becomes in a changed field: `undefined` when it stays
 * as it is, `null` when it cannot be converted and is removed.
 */
function conversion(
  value: unknown,
  field: CollectionField,
  previous: CollectionField,
) {
  if (value === undefined) {
    return undefined;
  }

  const next = convertItemValue(value, field, previous);

  if (JSON.stringify(next) === JSON.stringify(value)) {
    return undefined;
  }

  return next ?? null;
}

/**
 * A changed field's new values in one item, found by its ID `i` and
 * environment `e`: `d` for the draft, `p` for the published copy.
 */
type FieldConversion = {
  i: string;
  e: ItemEnvironment;
  d?: ItemValue | null;
  p?: ItemValue | null;
};

/** A field as it is saved, and as it was before. */
export type FieldChange = { field: CollectionField; previous: CollectionField };

/** A changed field's values as they read before and after it changes. */
type StoredFieldValues = {
  id: string;
  environment: ItemEnvironment;
  draft: string;
  published: string | null;
};

export function fieldConversions(
  change: FieldChange,
  rows: StoredFieldValues[],
) {
  const { field, previous } = change;
  const conversions: FieldConversion[] = [];

  for (const row of rows) {
    const draft = conversion(storedValue(row.draft, field.id), field, previous);
    const published = conversion(
      storedValue(row.published, field.id),
      field,
      previous,
    );

    if (draft !== undefined || published !== undefined) {
      conversions.push({
        i: row.id,
        e: row.environment,
        ...(draft === undefined ? {} : { d: draft }),
        ...(published === undefined ? {} : { p: published }),
      });
    }
  }

  return conversions;
}

/**
 * The most characters of conversions one statement takes as a parameter,
 * well inside D1's 2 MB limit on a value even when every character takes
 * three bytes.
 */
const conversionParameterSize = 500_000;

/**
 * Splits `entries` into groups whose JSON stays within one parameter, so a
 * field with many large values converts in several statements of the same
 * batch.
 */
export function parameterChunks<Entry>(entries: Entry[]) {
  const chunks: Entry[][] = [];
  let chunk: Entry[] = [];
  let size = 0;

  for (const entry of entries) {
    const entrySize = JSON.stringify(entry).length + 1;

    if (chunk.length > 0 && size + entrySize > conversionParameterSize) {
      chunks.push(chunk);
      chunk = [];
      size = 0;
    }

    chunk.push(entry);
    size += entrySize;
  }

  return chunk.length > 0 ? [...chunks, chunk] : chunks;
}

/**
 * Each item's stored values of `fieldIds`, as JSON objects, read without the
 * rest of its values.
 */
export function readFieldValues(
  db: Database,
  collectionId: string,
  fieldIds: string[],
  environment?: ItemEnvironment,
  authorized?: SQL,
) {
  const listed = JSON.stringify(fieldIds);

  return db
    .select({
      id: collectionItems.id,
      environment: collectionItems.environment,
      revision: collectionItems.revision,
      publishedRevision: collectionItems.publishedRevision,
      draft: sql<string>`(SELECT json_group_object(listed.value, json(${collectionItems.draft} -> ('$."' || listed.value || '"'))) FROM json_each(${listed}) AS listed)`,
      published: sql<
        string | null
      >`CASE WHEN ${collectionItems.published} IS NULL THEN NULL ELSE (SELECT json_group_object(listed.value, json(${collectionItems.published} -> ('$."' || listed.value || '"'))) FROM json_each(${listed}) AS listed) END`,
    })
    .from(collectionItems)
    .where(
      and(
        eq(collectionItems.collectionId, collectionId),
        isNull(collectionItems.deletedAt),
        environment === undefined
          ? undefined
          : eq(collectionItems.environment, environment),
        authorized,
      ),
    );
}

/** What an item's published values become: `p` by field, null for none. */
export type ConvertedItem = { i: string; p: Record<string, ItemValue | null> };

/**
 * What saving `fields` would make of a collection's published live items,
 * those that stay as they are left out.
 */
export async function convertedItems(
  db: Database,
  current: { id: string } & Parameters<typeof knownFields>[0],
  fields: CollectionFields,
) {
  const changed = changedFields(knownFields(current), fields);
  const converted = new Map<string, ConvertedItem['p']>();

  if (changed.length === 0) {
    return [];
  }

  const rows = await readFieldValues(
    db,
    current.id,
    changed.map(({ field }) => field.id),
    'live',
  );

  for (const change of changed) {
    for (const { i, p } of fieldConversions(change, rows)) {
      if (p !== undefined) {
        converted.set(i, { ...converted.get(i), [change.field.id]: p });
      }
    }
  }

  return [...converted].map(([i, p]): ConvertedItem => ({ i, p }));
}
