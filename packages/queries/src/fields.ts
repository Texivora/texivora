import type { QueryCollection } from './collections';
import { createDisplay } from './display';
import type { Expression, Query, Select } from './tree';
import {
  expressionParts,
  nestedSelect,
  selectExpressions,
  selectSources,
} from './walk';

/**
 * Whether an expression decides which row the columns beside it come from, as
 * SQLite does for a column selected next to `MIN` or `MAX`.
 */
function choosesRow(expression: Expression) {
  return expressionParts(expression).some(
    (part) =>
      part.type === 'function' &&
      ['min', 'max'].includes(part.name.toLowerCase()) &&
      part.args.length === 1,
  );
}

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
  const display = createDisplay(collections, query);
  // The columns needed of each source, by its key.
  const needed = new Map<string, Set<string>>();

  /** Notes what a select needs for `keys` of its columns, or for them all. */
  function visit(select: Select, keys?: ReadonlySet<string>) {
    const others = selectExpressions({ ...select, columns: [] });
    // `ORDER BY 2` names a result column by its position.
    const ordered = new Set(
      others
        .flatMap(expressionParts)
        .flatMap((part) => (part.type === 'output' ? [part.index] : [])),
    );
    const kept = display.outputs(select).filter(
      ({ key, expression }, index) =>
        !keys ||
        keys.has(key) ||
        // Every column decides which rows `DISTINCT` keeps.
        select.distinct ||
        ordered.has(index) ||
        choosesRow(expression),
    );

    for (const part of [
      ...kept.map(({ expression }) => expression),
      ...others,
    ].flatMap(expressionParts)) {
      if (part.type === 'column') {
        needed.set(
          part.source,
          (needed.get(part.source) ?? new Set()).add(part.column),
        );
      }

      const inside = nestedSelect(part);

      if (inside) {
        visit(inside);
      }
    }

    // Last, once every use of these sources is known.
    for (const source of selectSources(select)) {
      if (source.type === 'query') {
        visit(source.query, needed.get(source.key) ?? new Set());
      }
    }
  }

  visit(query, shown);

  return [...needed.values()].some((columns) => columns.has(fieldId));
}
