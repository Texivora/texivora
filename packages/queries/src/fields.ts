import type { QueryCollection } from './collections';
import { createDisplay } from './display';
import type { Query } from './tree';
import { allSelects, expressionParts, selectExpressions } from './walk';

/**
 * Whether a query needs a field: to filter, sort or join its rows, or for one
 * of the result columns in `shown`, named by their keys. A field that only
 * another result column reads, as `SELECT *` often does, does not count.
 */
export function queryNeedsField(
  query: Query,
  collections: readonly QueryCollection[],
  fieldId: string,
  shown: ReadonlySet<string>,
) {
  const outputs = createDisplay(collections, query).outputs(query);
  // `ORDER BY 2` names a result column by its position.
  const ordered = new Set(
    selectExpressions({ ...query, columns: [] })
      .flatMap(expressionParts)
      .flatMap((part) => (part.type === 'output' ? [part.index] : [])),
  );
  const needed = outputs.filter(
    // Every column decides which rows `DISTINCT` keeps.
    ({ key }, index) => query.distinct || shown.has(key) || ordered.has(index),
  );

  return allSelects({
    ...query,
    columns: needed.map(({ expression }) => ({
      type: 'expression',
      expression,
      alias: null,
    })),
  })
    .flatMap(selectExpressions)
    .flatMap(expressionParts)
    .some((part) => part.type === 'column' && part.column === fieldId);
}
