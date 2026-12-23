import type { ColumnType, QueryCollection } from './collections';
import { createDisplay } from './display';
import { findFunction } from './functions';
import type { Expression, Query, QueryValue, Select } from './tree';
import { allSelects, expressionParts, selectExpressions } from './walk';

/** A column a query returns, as links and the results table name it. */
export type QueryColumn = {
  key: string;
  name: string;
  type: ColumnType;
  /** The field it reads as it is, if it is one. */
  field: { collectionId: string; fieldId: string } | null;
};

/** A parameter a query takes, typed by what it is compared with. */
export type QueryParameter = { name: string; type: ColumnType };

/**
 * What a query returns: its columns, whether it is a list or one row, and
 * the parameters it needs.
 */
export type QueryDescription = {
  columns: QueryColumn[];
  shape: 'list' | 'one';
  parameters: QueryParameter[];
};

const comparisons = new Set(['=', '!=', '<', '<=', '>', '>=', 'is', 'is not']);
const textMatches = new Set(['like', 'not like', 'glob']);

const currentTypes = {
  date: 'date',
  time: 'text',
  timestamp: 'datetime',
} as const satisfies Record<string, ColumnType>;

function valueType(value: QueryValue): ColumnType {
  if (value === null) {
    return 'unknown';
  }

  if (typeof value === 'string') {
    return 'text';
  }

  return typeof value === 'number' ? 'number' : 'boolean';
}

function known(...types: ColumnType[]) {
  return types.find((type) => type !== 'unknown') ?? 'unknown';
}

/** Types of a query's expressions and parameters, by what they read. */
export function createTypes(
  collections: readonly QueryCollection[],
  query: Query,
) {
  const display = createDisplay(collections, query);
  // A select's own result columns, for output references inside it.
  const owners = new Map<Expression, Select>();

  for (const select of allSelects(query)) {
    for (const expression of selectExpressions(select).flatMap(
      expressionParts,
    )) {
      owners.set(expression, select);
    }
  }

  function columnType(source: string, column: string): ColumnType {
    const owner = display.source(source);

    if (!owner) {
      return 'unknown';
    }

    if (owner.type === 'query') {
      const output = display
        .outputs(owner.query)
        .find((candidate) => candidate.key === column);

      return output ? typeOf(output.expression) : 'unknown';
    }

    return (
      display.collectionColumn({ type: 'column', source, column })?.type ??
      'unknown'
    );
  }

  function typeOf(expression: Expression): ColumnType {
    switch (expression.type) {
      case 'column':
        return columnType(expression.source, expression.column);

      case 'output': {
        const owner = owners.get(expression);
        const output = owner
          ? display.outputs(owner)[expression.index]
          : undefined;

        return output ? typeOf(output.expression) : 'unknown';
      }

      case 'value':
        return valueType(expression.value);
      case 'parameter':
        return 'unknown';
      case 'current':
        return currentTypes[expression.value];
      case 'unary':
        return expression.operator === 'not' ? 'boolean' : 'number';
      case 'binary':
        if (expression.operator === '||') {
          return 'text';
        }

        return ['+', '-', '*', '/', '%'].includes(expression.operator)
          ? 'number'
          : 'boolean';
      case 'in':
      case 'in-query':
      case 'between':
      case 'exists':
        return 'boolean';

      case 'function': {
        const definition = findFunction(
          expression.name,
          expression.args.length,
        );
        const [first, second] = expression.args;

        if (!definition) {
          return 'unknown';
        }

        if (definition.result === 'first') {
          return known(...expression.args.map(typeOf));
        }

        if (definition.result === 'second') {
          const chosen = second ?? first;

          return chosen ? typeOf(chosen) : 'unknown';
        }

        return definition.result;
      }

      case 'count-all':
        return 'number';
      case 'case':
        return known(
          ...expression.branches.map((branch) => typeOf(branch.result)),
          ...(expression.otherwise ? [typeOf(expression.otherwise)] : []),
        );
      case 'cast':
        return expression.as === 'text' ? 'text' : 'number';

      case 'subquery': {
        const [first] = display.outputs(expression.query);

        return first ? typeOf(first.expression) : 'unknown';
      }
    }
  }

  // What a parameter is compared with gives its type.
  function parameterTypes() {
    const types = new Map<string, ColumnType>();

    function note(expression: Expression, type: ColumnType) {
      if (expression.type !== 'parameter') {
        return;
      }

      const current = types.get(expression.name) ?? 'unknown';

      types.set(expression.name, known(current, type));
    }

    for (const select of allSelects(query)) {
      for (const expression of selectExpressions(select).flatMap(
        expressionParts,
      )) {
        if (expression.type === 'parameter' && !types.has(expression.name)) {
          types.set(expression.name, 'unknown');
        }

        if (
          expression.type === 'binary' &&
          comparisons.has(expression.operator)
        ) {
          note(expression.left, typeOf(expression.right));
          note(expression.right, typeOf(expression.left));
        }

        if (
          expression.type === 'binary' &&
          textMatches.has(expression.operator)
        ) {
          note(expression.right, 'text');
        }

        if (expression.type === 'in') {
          for (const value of expression.values) {
            note(value, typeOf(expression.operand));
          }
        }

        if (expression.type === 'between') {
          note(expression.low, typeOf(expression.operand));
          note(expression.high, typeOf(expression.operand));
        }
      }

      for (const bound of [select.limit, select.offset]) {
        if (bound) {
          note(bound, 'number');
        }
      }
    }

    return [...types].map(([name, type]) => ({
      name,
      type: type === 'unknown' ? 'text' : type,
    }));
  }

  return { display, typeOf, parameterTypes };
}

/**
 * The collection a query's rows are items of and the column that holds their
 * addresses, if it returns them; undefined when it groups rows.
 */
export function itemAddressColumn(
  query: Query,
  collections: readonly QueryCollection[],
) {
  const source = query.from?.source;

  if (source?.type !== 'collection' || query.groupBy.length > 0) {
    return undefined;
  }

  const column = createTypes(collections, query)
    .display.outputs(query)
    .find(
      ({ expression }) =>
        expression.type === 'column' &&
        expression.source === source.key &&
        expression.column === 'slug',
    );

  return { collection: source.collectionId, column: column?.key };
}

/**
 * The parameter a query finds one item by, as `WHERE slug = :slug` does, or
 * undefined when it does not look an item up by its address.
 */
export function itemLookupParameter(query: Query) {
  const source = query.from?.source;

  function lookup(expression: Expression | null): string | undefined {
    if (expression?.type !== 'binary') {
      return undefined;
    }

    const { operator, left, right } = expression;

    if (operator === 'and') {
      return lookup(left) ?? lookup(right);
    }

    if (operator !== '=') {
      return undefined;
    }

    const [column, parameter] =
      left.type === 'parameter' ? [right, left] : [left, right];

    return column.type === 'column' &&
      column.source === source?.key &&
      column.column === 'slug' &&
      parameter.type === 'parameter'
      ? parameter.name
      : undefined;
  }

  return source?.type === 'collection' ? lookup(query.where) : undefined;
}

/** What a query returns and the parameters it needs. */
export function describeQuery(
  query: Query,
  collections: readonly QueryCollection[],
): QueryDescription {
  const types = createTypes(collections, query);
  const columns = types.display.outputs(query).map((output) => {
    const column =
      output.expression.type === 'column'
        ? types.display.collectionColumn(output.expression)
        : undefined;
    const source =
      output.expression.type === 'column'
        ? types.display.source(output.expression.source)
        : undefined;

    return {
      key: output.key,
      name: output.name,
      type: types.typeOf(output.expression),
      field:
        column?.field && source?.type === 'collection'
          ? { collectionId: source.collectionId, fieldId: column.field.id }
          : null,
    };
  });
  const single = query.limit?.type === 'value' && query.limit.value === 1;

  return {
    columns,
    shape: single ? 'one' : 'list',
    parameters: types.parameterTypes(),
  };
}
