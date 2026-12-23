import type { QueryCollection } from '../collections';
import type {
  BinaryOperator,
  ColumnReference,
  Expression,
  Query,
  ResultColumn,
} from '../tree';
import { expandAll, flowSources, sameColumn } from './steps';
import type {
  Flow,
  FlowColumn,
  FlowCondition,
  FlowFilter,
  FlowJoin,
  FlowOperator,
  FlowReference,
  FlowSource,
  FlowSummary,
  FlowSummaryFunction,
  FlowValue,
} from './types';

/** Thrown when a query says more than a flow can show. */
class DoesNotFit extends Error {}

type Pattern = {
  operator: 'contains' | 'starts' | 'ends';
  value: FlowValue;
};

const summaryFunctions = new Set<string>(['count', 'sum', 'avg', 'min', 'max']);
const turned: Partial<Record<BinaryOperator, FlowOperator>> = {
  '=': '=',
  '!=': '!=',
  '<': '>',
  '<=': '>=',
  '>': '<',
  '>=': '<=',
};

function fail(): never {
  throw new DoesNotFit();
}

function flatten(
  expression: Expression,
  operator: BinaryOperator,
): Expression[] {
  if (expression.type === 'binary' && expression.operator === operator) {
    return [
      ...flatten(expression.left, operator),
      ...flatten(expression.right, operator),
    ];
  }

  return [expression];
}

function isValue(expression: Expression) {
  return (
    expression.type === 'value' ||
    expression.type === 'parameter' ||
    (expression.type === 'current' && expression.value === 'date')
  );
}

function readValue(expression: Expression): FlowValue {
  if (expression.type === 'value') {
    return { type: 'value', value: expression.value };
  }

  if (expression.type === 'parameter') {
    return { type: 'parameter', name: expression.name };
  }

  if (expression.type === 'current' && expression.value === 'date') {
    return { type: 'today' };
  }

  return fail();
}

function isPercent(expression: Expression | undefined) {
  return expression?.type === 'value' && expression.value === '%';
}

// LIKE patterns the flow writes: text with % before, after or both, or a
// parameter between them.
function readPattern(expression: Expression): Pattern {
  if (expression.type === 'value' && typeof expression.value === 'string') {
    const text = expression.value;

    if (text.length >= 2 && text.startsWith('%') && text.endsWith('%')) {
      return {
        operator: 'contains',
        value: { type: 'value', value: text.slice(1, -1) },
      };
    }

    if (text.startsWith('%')) {
      return {
        operator: 'ends',
        value: { type: 'value', value: text.slice(1) },
      };
    }

    if (text.endsWith('%')) {
      return {
        operator: 'starts',
        value: { type: 'value', value: text.slice(0, -1) },
      };
    }

    return fail();
  }

  const [first, second, third, ...rest] = flatten(expression, '||');

  if (rest.length > 0) {
    return fail();
  }

  if (isPercent(first) && second?.type === 'parameter' && isPercent(third)) {
    return { operator: 'contains', value: readValue(second) };
  }

  if (third === undefined && isPercent(first) && second?.type === 'parameter') {
    return { operator: 'ends', value: readValue(second) };
  }

  if (third === undefined && first?.type === 'parameter' && isPercent(second)) {
    return { operator: 'starts', value: readValue(first) };
  }

  return fail();
}

function readCondition(
  expression: Expression,
  reference: (expression: Expression) => FlowReference,
): FlowCondition {
  if (expression.type !== 'binary') {
    return fail();
  }

  const { operator, left, right } = expression;

  if (
    (operator === 'is' || operator === 'is not') &&
    right.type === 'value' &&
    right.value === null
  ) {
    return {
      reference: reference(left),
      operator: operator === 'is' ? 'empty' : 'filled',
      value: null,
    };
  }

  if (operator === 'like') {
    return { reference: reference(left), ...readPattern(right) };
  }

  const flipped = turned[operator];

  if (!flipped) {
    return fail();
  }

  if (isValue(right)) {
    return {
      reference: reference(left),
      operator: operator as FlowOperator,
      value: readValue(right),
    };
  }

  if (isValue(left)) {
    return {
      reference: reference(right),
      operator: flipped,
      value: readValue(left),
    };
  }

  return fail();
}

function readFilter(
  expression: Expression,
  reference: (expression: Expression) => FlowReference,
): FlowFilter {
  const all = flatten(expression, 'and');
  const parts = all.length > 1 ? all : flatten(expression, 'or');

  return {
    match: all.length > 1 || parts.length === 1 ? 'all' : 'any',
    conditions: parts.map((part) => readCondition(part, reference)),
  };
}

function readSummary(
  expression: Expression,
  isSource: (expression: Expression) => expression is ColumnReference,
): Omit<FlowSummary, 'name'> | null {
  if (expression.type === 'count-all') {
    return { function: 'count', column: null };
  }

  if (
    expression.type !== 'function' ||
    !summaryFunctions.has(expression.name) ||
    expression.distinct
  ) {
    return null;
  }

  const [column, ...rest] = expression.args;

  if (!column || rest.length > 0 || !isSource(column)) {
    return fail();
  }

  return {
    function: expression.name as FlowSummaryFunction,
    column: { type: 'column', source: column.source, column: column.column },
  };
}

function sameSummary(
  left: Omit<FlowSummary, 'name'>,
  right: Omit<FlowSummary, 'name'>,
) {
  if (left.function !== right.function) {
    return false;
  }

  if (left.column === null || right.column === null) {
    return left.column === right.column;
  }

  return sameColumn(left.column, right.column);
}

// A join fits when it follows a reference field: `id` on one side and the
// field on the other.
function readJoin(
  join: NonNullable<Query['from']>['joins'][number],
  sources: FlowSource[],
  collections: readonly QueryCollection[],
): FlowJoin {
  const { source, on } = join;

  if (
    join.type === 'cross' ||
    source.type !== 'collection' ||
    on?.type !== 'binary' ||
    on.operator !== '=' ||
    on.left.type !== 'column' ||
    on.right.type !== 'column'
  ) {
    return fail();
  }

  const mine = [on.left, on.right].find((side) => side.source === source.key);
  const other = [on.left, on.right].find((side) =>
    sources.some((earlier) => earlier.key === side.source),
  );

  if (!mine || !other || mine === other) {
    return fail();
  }

  const outward = mine.column === 'id';

  if (!outward && other.column !== 'id') {
    return fail();
  }

  const field = outward ? other.column : mine.column;
  const holder = outward
    ? sources.find((earlier) => earlier.key === other.source)?.collectionId
    : source.collectionId;
  const pointedAt = outward
    ? source.collectionId
    : sources.find((earlier) => earlier.key === other.source)?.collectionId;
  const known = collections
    .find((collection) => collection.id === holder)
    ?.fields.find((candidate) => candidate.id === field);

  // A field that is gone is shown as a broken link; any other field that
  // does not point at the other collection is not a link.
  if (
    known &&
    (known.type !== 'reference' || known.collectionId !== pointedAt)
  ) {
    return fail();
  }

  return {
    key: source.key,
    collectionId: source.collectionId,
    alias: source.alias,
    to: other.source,
    field,
    direction: outward ? 'out' : 'in',
    keepUnmatched: join.type === 'left',
  };
}

function sameColumns(left: ColumnReference[], right: ColumnReference[]) {
  return (
    left.length === right.length &&
    left.every((column, index) => {
      const other = right[index];

      return other !== undefined && sameColumn(column, other);
    })
  );
}

function readFlow(query: Query, collections: readonly QueryCollection[]) {
  if (query.distinct || !query.from) {
    return fail();
  }

  const first = query.from.source;

  if (first.type !== 'collection') {
    return fail();
  }

  const flow: Flow = {
    source: {
      key: first.key,
      collectionId: first.collectionId,
      alias: first.alias,
    },
    joins: [],
    filter: null,
    group: null,
    groupFilter: null,
    sort: null,
    columns: null,
    limit: null,
  };

  for (const join of query.from.joins) {
    flow.joins.push(readJoin(join, flowSources(flow), collections));
  }

  const keys = new Set(flowSources(flow).map((source) => source.key));

  function isSource(expression: Expression): expression is ColumnReference {
    return expression.type === 'column' && keys.has(expression.source);
  }

  function sourceColumn(expression: Expression): ColumnReference {
    if (!isSource(expression)) {
      return fail();
    }

    return {
      type: 'column',
      source: expression.source,
      column: expression.column,
    };
  }

  // What each column of the result is, by position, as ORDER BY 2 reads.
  const outputs = query.columns.flatMap((column: ResultColumn) =>
    column.type === 'all' ? column.columns : [column.expression],
  );

  function resolve(expression: Expression) {
    if (expression.type === 'output') {
      return outputs[expression.index] ?? fail();
    }

    return expression;
  }

  if (query.where) {
    flow.filter = readFilter(query.where, sourceColumn);
  }

  const grouped =
    query.groupBy.length > 0 ||
    query.having !== null ||
    query.columns.some(
      (column) =>
        column.type === 'expression' &&
        readSummary(column.expression, isSource) !== null,
    );

  if (grouped) {
    readGroup(query, flow, { isSource, sourceColumn, resolve });
  } else {
    readColumns(query, flow, collections, sourceColumn);
    flow.sort = query.orderBy.length
      ? query.orderBy.map((ordering) => ({
          reference: sourceColumn(resolve(ordering.expression)),
          direction: ordering.direction,
        }))
      : null;
  }

  if (query.limit) {
    flow.limit = {
      count: readValue(query.limit),
      skip: query.offset ? readValue(query.offset) : null,
    };
  }

  return flow;
}

type Readers = {
  isSource: (expression: Expression) => expression is ColumnReference;
  sourceColumn: (expression: Expression) => ColumnReference;
  resolve: (expression: Expression) => Expression;
};

function readGroup(
  query: Query,
  flow: Flow,
  { isSource, sourceColumn, resolve }: Readers,
) {
  const by = query.groupBy.map((expression) =>
    sourceColumn(resolve(expression)),
  );
  const summaries: FlowSummary[] = [];

  function summaryIndex(expression: Expression) {
    const summary = readSummary(expression, isSource) ?? fail();
    const index = summaries.findIndex((known) => sameSummary(known, summary));

    if (index !== -1) {
      return index;
    }

    summaries.push({ ...summary, name: null });

    return summaries.length - 1;
  }

  function groupReference(expression: Expression): FlowReference {
    const resolved = resolve(expression);

    if (isSource(resolved)) {
      const column = sourceColumn(resolved);

      return by.some((known) => sameColumn(known, column)) ? column : fail();
    }

    return { type: 'summary', index: summaryIndex(resolved) };
  }

  const columns = query.columns.map((column): FlowColumn => {
    if (column.type === 'all') {
      return fail();
    }

    if (isSource(column.expression)) {
      return {
        type: 'reference',
        reference: groupReference(column.expression),
        name: column.alias,
      };
    }

    const summary = readSummary(column.expression, isSource) ?? fail();
    summaries.push({ ...summary, name: column.alias });

    return {
      type: 'reference',
      reference: { type: 'summary', index: summaries.length - 1 },
      name: null,
    };
  });

  flow.group = { by, summaries };
  flow.groupFilter = query.having
    ? readFilter(query.having, groupReference)
    : null;
  flow.sort = query.orderBy.length
    ? query.orderBy.map((ordering) => ({
        reference: groupReference(ordering.expression),
        direction: ordering.direction,
      }))
    : null;

  // Without a Columns step, a group shows its columns, then its summaries.
  const shownAsGrouped =
    columns.length === by.length + summaries.length &&
    columns.every((column, index) => {
      if (column.type !== 'reference' || column.name !== null) {
        return false;
      }

      const grouped = by[index];

      if (grouped) {
        return (
          column.reference.type === 'column' &&
          sameColumn(column.reference, grouped)
        );
      }

      return (
        column.reference.type === 'summary' &&
        column.reference.index === index - by.length
      );
    });

  flow.columns = shownAsGrouped ? null : columns;
}

function readColumns(
  query: Query,
  flow: Flow,
  collections: readonly QueryCollection[],
  sourceColumn: (expression: Expression) => ColumnReference,
) {
  const [only, ...rest] = query.columns;

  if (
    only?.type === 'all' &&
    only.source === null &&
    rest.length === 0 &&
    sameColumns(only.columns, expandAll(flow, collections, null))
  ) {
    return;
  }

  // `*` that stood for other columns than it would now keeps those.
  flow.columns = query.columns.flatMap((column): FlowColumn[] => {
    if (column.type === 'all') {
      if (
        sameColumns(column.columns, expandAll(flow, collections, column.source))
      ) {
        return [{ type: 'all', source: column.source }];
      }

      return column.columns.map((reference) => ({
        type: 'reference',
        reference: sourceColumn(reference),
        name: null,
      }));
    }

    return [
      {
        type: 'reference',
        reference: sourceColumn(column.expression),
        name: column.alias,
      },
    ];
  });
}

/**
 * The flow a query draws, or `null` when it says more than a flow can
 * show, such as a nested query or `DISTINCT`. Such a query opens in code.
 */
export function flowOf(
  query: Query,
  collections: readonly QueryCollection[],
): Flow | null {
  try {
    return readFlow(query, collections);
  } catch (error) {
    if (error instanceof DoesNotFit) {
      return null;
    }

    throw error;
  }
}
