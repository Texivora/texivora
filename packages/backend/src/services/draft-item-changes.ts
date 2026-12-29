import {
  type CollectionField,
  type CollectionFields,
  type Component,
  expandCopies,
  type ItemValue,
  type ItemValues,
  type PageDocument,
  pageDataVariables,
  type Variable,
} from '@texivora/kernel';
import {
  type QueryCollection,
  queryCollections,
  readStoredQuery,
} from '@texivora/queries';
import { sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Actor } from './actor';
import { Database } from './database';
import { allReferences } from './draft-items';
import { seesPage } from './ownership';
import { hiddenPageName } from './saved-pages';

type ValuesOf = Parameters<typeof allReferences>[0];

/**
 * What the images, pages and items that some items point at are called, by ID.
 * Those of a draft count too, and an item without a title has its address.
 */
export const readNames = Effect.fnUntraced(function* (
  projectId: string,
  draftId: string,
  items: ValuesOf,
) {
  const { assetIds, pageIds, items: pointed } = allReferences(items);
  const ids = [...assetIds, ...pageIds, ...pointed.map(({ itemId }) => itemId)];

  if (ids.length === 0) {
    return new Map<string, string>();
  }

  const { db, query } = yield* Database;
  const { id: actorId } = yield* Actor;
  const wanted = sql`(SELECT value FROM json_each(${JSON.stringify(ids)}))`;
  const title = sql`(SELECT item.draft ->> ('$."' || (field.value ->> '$.id') || '"') FROM json_each(collection.fields) field WHERE field.value ->> '$.type' = 'text' ORDER BY field.key LIMIT 1)`;
  const rows = yield* query(() =>
    db.all<{ id: string; name: string }>(
      sql`SELECT resource_id AS id, coalesce(document ->> '$.name', document ->> '$.slug') AS name FROM draft_changes WHERE draft_id = ${draftId} AND resource_id IN ${wanted} UNION ALL SELECT id, name FROM project_assets WHERE application_id = ${projectId} AND id IN ${wanted} UNION ALL SELECT id, CASE WHEN ${seesPage(actorId, sql`project_pages.id`)} THEN name ELSE ${hiddenPageName} END FROM project_pages WHERE application_id = ${projectId} AND id IN ${wanted} UNION ALL SELECT item.id, coalesce(nullif(${title}, ''), item.slug) FROM collection_items item JOIN project_collections collection ON collection.id = item.collection_id WHERE item.application_id = ${projectId} AND item.environment = 'live' AND item.id IN ${wanted}`,
    ),
  );

  return new Map(rows.map(({ id, name }) => [id, name]));
});

/** A value as a person reads it. */
function valueText(
  value: ItemValue | undefined,
  { type }: CollectionField,
  names: ReadonlyMap<string, string>,
) {
  if (value === undefined) {
    return '';
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (typeof value !== 'object') {
    return type === 'image' || type === 'reference'
      ? (names.get(String(value)) ?? 'Something deleted')
      : String(value);
  }

  switch (value.type) {
    case 'openUrl':
      return value.url;
    case 'email':
      return value.address;
    case 'call':
      return value.phone;
    case 'navigate':
      return names.get(value.pageId) ?? 'A deleted page';
    default:
      return 'A place on the page';
  }
}

/** The fields whose values differ, before and after. */
export function fieldChanges(
  fields: CollectionFields,
  before: ItemValues,
  after: ItemValues,
  names: ReadonlyMap<string, string>,
) {
  return fields
    .filter(
      ({ id }) => JSON.stringify(before[id]) !== JSON.stringify(after[id]),
    )
    .map((field) => ({
      id: field.id,
      name: field.name,
      before: valueText(before[field.id], field, names),
      after: valueText(after[field.id], field, names),
    }));
}

/**
 * The pages that show items of a collection: the one made for each of them
 * first, and then those with a variable that reads them.
 */
export function pagesOfCollection<
  Page extends { id: string; document: PageDocument },
>(
  collectionId: string,
  pages: readonly Page[],
  {
    components,
    variables,
    collections,
  }: {
    components: readonly Component[];
    variables: readonly Variable[];
    collections: readonly QueryCollection[];
  },
) {
  const reading = new Set(
    variables
      .filter(({ source }) => {
        const query =
          source.type === 'query' &&
          readStoredQuery(source.query, collections).query;

        return query && queryCollections(query).includes(collectionId);
      })
      .map(({ id }) => id),
  );
  const made = pages.filter(
    ({ document }) => document.itemsOf === collectionId,
  );

  return [
    ...made,
    ...pages.filter(
      (page) =>
        !made.includes(page) &&
        pageDataVariables(expandCopies(page.document, components)).some((id) =>
          reading.has(id),
        ),
    ),
  ];
}
