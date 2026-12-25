import type { CollectionField } from '@texivora/kernel';
import {
  collectionColumns,
  itemColumns,
  type QueryCollection,
} from './collections';
import { describeQuery, type QueryDescription } from './describe';
import { createDisplay } from './display';
import { findFunction } from './functions';
import { quoteText } from './names';
import { createPrinter, type Frame, type Naming } from './print';
import type { Expression, Query, Select, Source } from './tree';
import {
  allSelects,
  expressionParts,
  selectExpressions,
  selectSources,
} from './walk';

/**
 * A query compiled to SQL. The caller defines a table expression named
 * `items` with the columns `id`, `collection_id`, `slug`, `created_at` and
 * `updated_at` in milliseconds, and `values` as JSON keyed by field ID,
 * holding only the rows the query may read. The compiled tables read each
 * collection out of it.
 */
export type CompiledQuery = {
  /** One table expression per collection, to follow `items` in `WITH`. */
  tables: string[];
  /** The select, split where each parameter's value goes. */
  strings: string[];
  /** The parameter whose value goes after each string but the last. */
  parameters: string[];
  /** What the query returns; its columns come back as c0, c1 and so on. */
  description: QueryDescription;
};

export type CompileOptions = {
  /** The most rows the query returns, whatever its own limit says. */
  maximumRows?: number;
};

const identifier =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sourceKey = /^s[0-9]{1,4}$/;
const parameterName = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const parameterMark = '\u0000';
const operators = new Set([
  'or',
  'and',
  '=',
  '!=',
  '<',
  '<=',
  '>',
  '>=',
  'is',
  'is not',
  'like',
  'not like',
  'glob',
  '+',
  '-',
  '*',
  '/',
  '%',
  '||',
]);
const unaryOperators = new Set(['not', '-', '+']);
const castTypes = new Set(['text', 'integer', 'real', 'numeric']);
const currentValues = new Set(['date', 'time', 'timestamp']);
const ownColumns = new Set<string>(itemColumns.map((column) => column.id));

function refuse(message: string): never {
  throw new Error(`The query cannot be compiled: ${message}`);
}

// A stored query is checked again before it becomes SQL, so a tree that
// did not come from `parseQuery` can only fail, never write other SQL.
function checkExpression(expression: Expression) {
  switch (expression.type) {
    case 'value':
      if (
        typeof expression.value === 'string' &&
        expression.value.includes(parameterMark)
      ) {
        refuse('text holds a null character.');
      }

      if (
        typeof expression.value === 'number' &&
        !Number.isFinite(expression.value)
      ) {
        refuse('a number is not finite.');
      }

      break;
    case 'parameter':
      if (!parameterName.test(expression.name)) {
        refuse(`the parameter ${expression.name} is misnamed.`);
      }

      break;
    case 'current':
      if (!currentValues.has(expression.value)) {
        refuse('an unknown current value.');
      }

      break;
    case 'unary':
      if (!unaryOperators.has(expression.operator)) {
        refuse('an unknown operator.');
      }

      break;
    case 'binary':
      if (!operators.has(expression.operator)) {
        refuse('an unknown operator.');
      }

      break;

    case 'function': {
      const definition = findFunction(expression.name, expression.args.length);

      if (!definition || definition.name !== expression.name) {
        refuse(`the function ${expression.name} is not allowed.`);
      }

      break;
    }

    case 'cast':
      if (!castTypes.has(expression.as)) {
        refuse('an unknown type.');
      }

      break;
    case 'output':
      if (!Number.isInteger(expression.index) || expression.index < 0) {
        refuse('an unknown result column.');
      }

      break;
    case 'column':
    case 'in':
    case 'in-query':
    case 'between':
    case 'count-all':
    case 'case':
    case 'exists':
    case 'subquery':
      break;
    default:
      refuse('an unknown expression.');
  }
}

function checkSource(source: Source) {
  if (!sourceKey.test(source.key)) {
    refuse('a source is misnamed.');
  }

  if (source.type === 'collection' && !identifier.test(source.collectionId)) {
    refuse('a collection is misnamed.');
  }
}

function checkQuery(query: Query) {
  for (const select of allSelects(query)) {
    selectSources(select).forEach(checkSource);

    for (const join of select.from?.joins ?? []) {
      if (!['inner', 'left', 'cross'].includes(join.type)) {
        refuse('an unknown join.');
      }
    }

    for (const ordering of select.orderBy) {
      if (ordering.direction !== 'asc' && ordering.direction !== 'desc') {
        refuse('an unknown order.');
      }
    }

    selectExpressions(select).flatMap(expressionParts).forEach(checkExpression);
  }
}

/**
 * A field's stored value as the type the query knows the field by. The two
 * differ only when the field's type changed after a site was published with
 * the query: a value is converted where that is plain, such as a number to
 * text or "12" to a number, and otherwise reads as empty.
 */
function fieldValue(field: CollectionField) {
  const path = quoteText(`$."${field.id}"`);
  const value = `"values"->>${path}`;
  const words = `trim(${value})`;
  const day = `substr(${words}, 1, 10)`;
  const part = (name: string) =>
    `"values"->>${quoteText(`$."${field.id}".${name}`)}`;
  const text = {
    text: value,
    integer: `"values"->${path}`,
    real: `"values"->${path}`,
    true: `'Yes'`,
    false: `'No'`,
    object: `coalesce(${part('url')}, ${part('address')}, ${part('phone')})`,
  };
  const conversions: Partial<
    Record<CollectionField['type'], Record<string, string>>
  > = {
    text,
    'long-text': text,
    formatted: text,
    number: {
      integer: value,
      real: value,
      true: '1',
      false: '0',
      // The outer CASE keeps text that is not JSON from being read as it.
      text: `CASE WHEN json_valid(${words}) THEN CASE WHEN json_type(${words}) IN ('integer', 'real') THEN ${words}->>'$' END END`,
    },
    boolean: {
      true: '1',
      false: '0',
      integer: `${value} <> 0`,
      real: `${value} <> 0`,
      text: `CASE WHEN lower(${words}) IN ('yes', 'true', '1', 'on') THEN 1 WHEN lower(${words}) IN ('no', 'false', '0', 'off') THEN 0 END`,
    },
    date: { text: `CASE WHEN date(${day}) = ${day} THEN ${day} END` },
    link: { object: value, text: value },
  };
  const cases = Object.entries(conversions[field.type] ?? { text: value }).map(
    ([type, result]) => `WHEN '${type}' THEN ${result}`,
  );

  return `CASE json_type("values", ${path}) ${cases.join(' ')} END`;
}

function moment(column: string) {
  return `strftime('%Y-%m-%dT%H:%M:%fZ', "${column}" / 1000.0, 'unixepoch')`;
}

function collectionTable(name: string, collection: QueryCollection) {
  if (!identifier.test(collection.id)) {
    refuse('a collection is misnamed.');
  }

  const fields = collectionColumns(collection).flatMap((column) => {
    if (!column.field) {
      return [];
    }

    if (!identifier.test(column.field.id)) {
      refuse('a field is misnamed.');
    }

    return [`${fieldValue(column.field)} AS "${column.field.id}"`];
  });
  const columns = [
    '"id"',
    '"slug"',
    `${moment('created_at')} AS "created_at"`,
    `${moment('updated_at')} AS "updated_at"`,
    ...fields,
  ];

  return `"${name}" AS (SELECT ${columns.join(', ')} FROM "items" WHERE "collection_id" = '${collection.id}')`;
}

/**
 * Compiles a checked query to SQL that reads only the items the caller's
 * `items` table holds. Every name in it is one the compiler made, and every
 * value is written out or bound, so nothing written in the query reaches
 * the SQL as it was written.
 */
export function compileQuery(
  query: Query,
  collections: readonly QueryCollection[],
  { maximumRows }: CompileOptions = {},
): CompiledQuery {
  if (
    maximumRows !== undefined &&
    (!Number.isSafeInteger(maximumRows) || maximumRows < 1)
  ) {
    refuse('the most rows must be a positive whole number.');
  }

  checkQuery(query);

  const display = createDisplay(collections, query);
  const tableNames = new Map<string, string>();

  function tableOf(collectionId: string) {
    const known = tableNames.get(collectionId);

    if (known) {
      return known;
    }

    const name = `t${tableNames.size + 1}`;

    tableNames.set(collectionId, name);

    return name;
  }

  function outputExpression(select: Select, index: number) {
    const output = display.outputs(select)[index];

    if (!output) {
      return refuse('an unknown result column.');
    }

    return output.expression;
  }

  // A limit or offset as a whole number, `missing` when it has no value,
  // as a parameter left empty does.
  function bound(expression: Expression, frame: Frame, missing: number) {
    return `coalesce(CAST(${printer.printExpression(expression, frame)} AS INTEGER), ${missing})`;
  }

  const naming: Naming = {
    source: (source, frame) => {
      if (source.type === 'query') {
        return `(${printer.printSelect(source.query, frame)}) AS "${source.key}"`;
      }

      if (
        !collections.some((collection) => collection.id === source.collectionId)
      ) {
        return refuse('it reads a collection the project does not have.');
      }

      return `"${tableOf(source.collectionId)}" AS "${source.key}"`;
    },
    column: (reference) => {
      const source = display.source(reference.source);

      if (!source) {
        return refuse('it reads a source it does not have.');
      }

      if (source.type === 'query') {
        const index = display
          .outputs(source.query)
          .findIndex((output) => output.key === reference.column);

        if (index === -1) {
          return refuse('it reads a column its query does not return.');
        }

        return `"${source.key}"."c${index}"`;
      }

      const column = display.collectionColumn(reference);

      if (
        !column ||
        !(ownColumns.has(column.id) || identifier.test(column.id))
      ) {
        return refuse('it reads a field the collection does not have.');
      }

      return `"${source.key}"."${column.id}"`;
    },
    columns: (frame) =>
      display
        .outputs(frame.select)
        .map(
          (output, index) =>
            `${printer.printExpression(output.expression, frame)} AS "c${index}"`,
        )
        .join(', '),
    // Result columns are written out in GROUP BY and HAVING, where SQLite
    // would read a name as a source's column first.
    output: (index, place, frame) =>
      place === 'order'
        ? String(index + 1)
        : `(${printer.printExpression(outputExpression(frame.select, index), frame)})`,
    parameter: (name) => `${parameterMark}${name}${parameterMark}`,
    limit: (frame) => {
      const { limit, offset } = frame.select;
      const skip = offset ? ` OFFSET max(${bound(offset, frame, 0)}, 0)` : '';

      if (frame.parent !== null || maximumRows === undefined) {
        return limit ? `LIMIT ${bound(limit, frame, -1)}${skip}` : '';
      }

      // A negative limit, as SQLite reads it, sets no limit, so it gets
      // the cap as no limit does.
      const asked = limit ? bound(limit, frame, maximumRows) : null;
      const count = asked
        ? `CASE WHEN ${asked} < 0 THEN ${maximumRows} ELSE min(${asked}, ${maximumRows}) END`
        : String(maximumRows);

      return `LIMIT ${count}${skip}`;
    },
  };
  const printer = createPrinter(naming);
  const pieces = printer.printSelect(query).split(parameterMark);

  return {
    tables: [...tableNames].map(([collectionId, name]) => {
      const collection = collections.find(
        (candidate) => candidate.id === collectionId,
      );

      return collection
        ? collectionTable(name, collection)
        : refuse('it reads a collection the project does not have.');
    }),
    strings: pieces.filter((_, index) => index % 2 === 0),
    parameters: pieces.filter((_, index) => index % 2 === 1),
    description: describeQuery(query, collections),
  };
}
