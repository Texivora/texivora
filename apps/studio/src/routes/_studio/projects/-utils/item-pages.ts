import {
  itemTitle,
  type Variable,
  type VariableSource,
} from '@texivora/kernel';
import {
  itemLookupParameter,
  parseQuery,
  type Query,
  type QueryCollection,
  quoteName,
} from '@texivora/queries';
import { type QueryPreview, queryPreviewOptions } from './query-preview';

/** The path parameter that holds the item in an item page's address. */
const itemParameter = 'slug';

/** The variable's source that holds the item a page is shown for. */
export function currentItemSource(
  collection: QueryCollection,
  sample: string,
): VariableSource | undefined {
  const { query } = parseQuery(
    `SELECT * FROM ${quoteName(collection.slug)} WHERE slug = :${itemParameter} LIMIT 1`,
    [collection],
  );

  return query
    ? {
        type: 'query',
        query: JSON.parse(JSON.stringify(query)),
        inputs: {
          [itemParameter]: { type: 'path', name: itemParameter, sample },
        },
      }
    : undefined;
}

/** The page's variable for the item it is shown for, if it has one. */
export function currentItemVariable(
  variables: readonly Variable[],
  pageId: string,
  collectionId: string,
) {
  return variables.find(({ scope, source }) => {
    if (source.type !== 'query' || !scope.pages.includes(pageId)) {
      return false;
    }

    const from = (source.query as Query).from?.source;

    const parameter = itemLookupParameter(source.query as Query);
    const input = parameter && source.inputs[parameter];

    // Others, such as related items, can read the address too.
    return (
      from?.type === 'collection' &&
      from.collectionId === collectionId &&
      input &&
      input.type === 'path' &&
      input.name === itemParameter
    );
  });
}

/** The development item a current item's variable is tried with. */
export function itemSample(source: VariableSource) {
  const input =
    source.type === 'query'
      ? Object.values(source.inputs).find(
          (item) => item.type === 'path' && item.name === itemParameter,
        )
      : undefined;

  return input?.type === 'path' ? input.sample : undefined;
}

/** The source tried with another development item. */
export function withItemSample(
  source: VariableSource,
  sample: string,
): VariableSource {
  return source.type === 'query'
    ? {
        ...source,
        inputs: Object.fromEntries(
          Object.entries(source.inputs).map(([name, input]) => [
            name,
            input.type === 'path' && input.name === itemParameter
              ? { ...input, sample }
              : input,
          ]),
        ),
      }
    : source;
}

/** Loads a collection's development items. */
export function sampleItemsOptions(
  projectId: string,
  partId: string,
  collectionSlug: string,
) {
  return queryPreviewOptions(projectId, partId, {
    query: `SELECT * FROM ${quoteName(collectionSlug)}`,
    parameters: {},
    steps: [],
  });
}

/** Each loaded item's address and title. */
export function sampleItems(collection: QueryCollection, data: QueryPreview) {
  if (data.status !== 'ready') {
    return [];
  }

  const address = data.columns.findIndex(({ key }) => key === itemParameter);

  return data.rows.flatMap((row) => {
    const slug = row[address];

    if (typeof slug !== 'string') {
      return [];
    }

    const values = Object.fromEntries(
      data.columns.flatMap(({ key }, index) => {
        const value = row[index] ?? null;

        return value === null ? [] : [[key, value]];
      }),
    );

    return [{ slug, title: itemTitle([...collection.fields], values) || slug }];
  });
}
