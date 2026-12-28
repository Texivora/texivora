import {
  type CollectionField,
  type CollectionFields,
  convertItemValue,
  type ItemValues,
  readItemValues,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { withoutRemoved } from './draft-overlay';
import type { DraftedCollection } from './draft-records';

type StoredValues = Record<string, unknown>;

/**
 * The project's collections as a draft adds, changes and deletes them. Changes
 * to one that was deleted since are left out.
 */
export function joinedCollections(
  saved: readonly QueryCollection[],
  drafted: readonly DraftedCollection[] = [],
  removed: readonly { id: string }[] = [],
): QueryCollection[] {
  return [
    ...withoutRemoved(saved, removed).map(
      (item) => drafted.find(({ id }) => id === item.id) ?? item,
    ),
    ...drafted.filter(({ base }) => base === undefined),
  ].map(({ id, name, slug, fields }) => ({ id, name, slug, fields }));
}

/** Stored values as other fields take them, where they can. */
export function convertedValues(
  fields: readonly CollectionField[],
  /** The fields the values were written for. */
  previous: readonly CollectionField[],
  stored: StoredValues,
): ItemValues {
  return Object.fromEntries(
    fields.flatMap((field) => {
      const before = previous.find(({ id }) => id === field.id) ?? field;
      const value = convertItemValue(stored[field.id], field, before);

      return value === undefined ? [] : [[field.id, value] as const];
    }),
  );
}

/**
 * An item's values in a draft as the project's own fields take them, without
 * the changes the draft makes to those. What the agent left as it was is as it
 * is saved. `lost` are the fields whose value has no place there.
 */
export function valuesWithoutChanges(
  values: ItemValues,
  /** What is saved of it, for an item the project has. */
  stored: StoredValues,
  drafted: readonly CollectionField[],
  saved: CollectionFields,
) {
  const original = readItemValues(saved, stored);
  const kept: ItemValues = {};
  const lost = drafted.filter(
    ({ id }) =>
      values[id] !== undefined && !saved.some((field) => field.id === id),
  );

  for (const field of saved) {
    const { id } = field;
    const change = drafted.find((item) => item.id === id);
    const untouched =
      !change ||
      JSON.stringify(values[id]) ===
        JSON.stringify(convertItemValue(original[id], change, field));
    const value = untouched
      ? original[id]
      : convertItemValue(values[id], field, change);

    if (value !== undefined) {
      kept[id] = value;
    }

    if (!untouched && value === undefined && values[id] !== undefined) {
      lost.push(field);
    }
  }

  return { values: kept, lost };
}

/** The fields that differ between two versions of a collection. */
export function fieldEdits(
  before: readonly CollectionField[],
  after: readonly CollectionField[],
) {
  const removed = before.filter(
    ({ id }) => !after.some((field) => field.id === id),
  );

  return [
    ...after.flatMap((field) => {
      const own = before.find(({ id }) => id === field.id);

      return JSON.stringify(own) === JSON.stringify(field)
        ? []
        : [{ id: field.id, before: own, after: field }];
    }),
    ...removed.map((field) => ({
      id: field.id,
      before: field,
      after: undefined,
    })),
  ];
}

/** Whether the fields that both versions have are in another order. */
export function isReordered(
  before: readonly CollectionField[],
  after: readonly CollectionField[],
) {
  function shared(
    fields: readonly CollectionField[],
    others: readonly CollectionField[],
  ) {
    return fields
      .filter(({ id }) => others.some((field) => field.id === id))
      .map(({ id }) => id)
      .join();
  }

  return shared(before, after) !== shared(after, before);
}

/** The items among `itemIds` that a draft does not fill a field in for. */
export function withoutValue(
  itemIds: readonly string[],
  fieldId: string,
  items: readonly { id: string; values: ItemValues }[],
) {
  return itemIds.filter((id) => {
    const value = items.find((item) => item.id === id)?.values[fieldId];

    return value === undefined || value === '';
  });
}
