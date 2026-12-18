import type { CollectionField, CollectionFieldType } from '@texivora/kernel';

/** A collection a query can name, with the fields it has now. */
export type QueryCollection = {
  id: string;
  name: string;
  slug: string;
  fields: readonly CollectionField[];
};

/** What a column holds: a field's type, an item's ID or a moment. */
export type ColumnType = CollectionFieldType | 'id' | 'datetime' | 'unknown';

/**
 * A column a collection offers. Its ID is the field's ID, or the name of
 * one of an item's own columns, which every item has.
 */
export type CollectionColumn = {
  id: string;
  name: string;
  type: ColumnType;
  field: CollectionField | null;
};

/** The columns every item has besides its fields, named as SQL names them. */
export const itemColumns = [
  { id: 'id', name: 'id', type: 'id', field: null },
  { id: 'slug', name: 'slug', type: 'text', field: null },
  { id: 'created_at', name: 'created_at', type: 'datetime', field: null },
  { id: 'updated_at', name: 'updated_at', type: 'datetime', field: null },
] as const satisfies readonly CollectionColumn[];

/**
 * A collection's columns: an item's own first, then its fields. A field
 * named like one of an item's own columns is left out, since the name
 * means the item's column.
 */
export function collectionColumns(
  collection: QueryCollection,
): CollectionColumn[] {
  const own = new Set<string>(itemColumns.map((column) => column.name));

  return [
    ...itemColumns,
    ...collection.fields
      .filter((field) => !own.has(field.name.toLowerCase()))
      .map((field) => ({
        id: field.id,
        name: field.name,
        type: field.type,
        field,
      })),
  ];
}

/** The collection a query names, by its address or its name. */
export function findCollection(
  collections: readonly QueryCollection[],
  name: string,
) {
  const wanted = name.toLowerCase();

  return (
    collections.find((collection) => collection.slug === wanted) ??
    collections.find((collection) => collection.name.toLowerCase() === wanted)
  );
}
