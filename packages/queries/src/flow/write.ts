import type { QueryCollection } from '../collections';
import type { Expression, Join, Query, ResultColumn } from '../tree';
import { expandAll, sameReference, summaryExpression } from './steps';
import type {
  Flow,
  FlowCondition,
  FlowFilter,
  FlowJoin,
  FlowReference,
  FlowValue,
} from './types';

/** A column of the result with the flow reference it shows, if one. */
type Output = { column: ResultColumn; reference: FlowReference | null };

const none: Expression = { type: 'value', value: null };

function valueExpression(value: FlowValue): Expression {
  if (value.type === 'today') {
    return { type: 'current', value: 'date' };
  }

  return value.type === 'parameter'
    ? { type: 'parameter', name: value.name }
    : { type: 'value', value: value.value };
}

function text(value: string): Expression {
  return { type: 'value', value };
}

function chain(operator: 'and' | 'or' | '||', parts: Expression[]) {
  return parts
    .slice(1)
    .reduce<Expression>(
      (left, right) => ({ type: 'binary', operator, left, right }),
      parts[0] ?? none,
    );
}

// Text a value contains, starts or ends with is a LIKE pattern, around a
// parameter as well as a written value.
function pattern(operator: 'contains' | 'starts' | 'ends', value: FlowValue) {
  const before = operator !== 'starts';
  const after = operator !== 'ends';

  if (value.type === 'value') {
    return text(
      `${before ? '%' : ''}${String(value.value ?? '')}${after ? '%' : ''}`,
    );
  }

  return chain('||', [
    ...(before ? [text('%')] : []),
    valueExpression(value),
    ...(after ? [text('%')] : []),
  ]);
}

function conditionExpression(
  condition: FlowCondition,
  reference: (reference: FlowReference) => Expression,
): Expression {
  const left = reference(condition.reference);
  const { operator } = condition;

  if (operator === 'empty' || operator === 'filled') {
    return {
      type: 'binary',
      operator: operator === 'empty' ? 'is' : 'is not',
      left,
      right: none,
    };
  }

  const value = condition.value ?? { type: 'value', value: null };

  if (operator === 'contains' || operator === 'starts' || operator === 'ends') {
    return {
      type: 'binary',
      operator: 'like',
      left,
      right: pattern(operator, value),
    };
  }

  return { type: 'binary', operator, left, right: valueExpression(value) };
}

function filterExpression(
  filter: FlowFilter | null,
  reference: (reference: FlowReference) => Expression,
) {
  if (!filter || filter.conditions.length === 0) {
    return null;
  }

  return chain(
    filter.match === 'all' ? 'and' : 'or',
    filter.conditions.map((condition) =>
      conditionExpression(condition, reference),
    ),
  );
}

/** How a join follows its reference field: `id` on the side pointed at. */
function linkExpression(join: FlowJoin): Expression {
  const outward = join.direction === 'out';

  return {
    type: 'binary',
    operator: '=',
    left: {
      type: 'column',
      source: join.key,
      column: outward ? 'id' : join.field,
    },
    right: {
      type: 'column',
      source: join.to,
      column: outward ? join.field : 'id',
    },
  };
}

function outputsOf(
  flow: Flow,
  collections: readonly QueryCollection[],
): Output[] {
  const summaries = flow.group?.summaries ?? [];

  function summaryOutput(index: number, name: string | null): Output {
    const summary = summaries[index];

    return {
      column: {
        type: 'expression',
        expression: summary ? summaryExpression(summary) : none,
        alias: name ?? summary?.name ?? null,
      },
      reference: { type: 'summary', index },
    };
  }

  if (!flow.columns?.length) {
    if (!flow.group) {
      return [
        {
          column: {
            type: 'all',
            source: null,
            columns: expandAll(flow, collections, null),
          },
          reference: null,
        },
      ] satisfies Output[];
    }

    return [
      ...flow.group.by.map(
        (column): Output => ({
          column: { type: 'expression', expression: column, alias: null },
          reference: column,
        }),
      ),
      ...summaries.map((_summary, index) => summaryOutput(index, null)),
    ] satisfies Output[];
  }

  return flow.columns.map((column): Output => {
    if (column.type === 'all') {
      return {
        column: {
          type: 'all',
          source: column.source,
          columns: expandAll(flow, collections, column.source),
        },
        reference: null,
      };
    }

    if (column.reference.type === 'summary') {
      return summaryOutput(column.reference.index, column.name);
    }

    return {
      column: {
        type: 'expression',
        expression: column.reference,
        alias: column.name,
      },
      reference: column.reference,
    };
  });
}

/** The output a reference is shown as, by its position, when it is named. */
function namedOutput(outputs: Output[], reference: FlowReference) {
  let index = 0;

  for (const output of outputs) {
    if (output.column.type === 'all') {
      index += output.column.columns.length;
      continue;
    }

    if (
      output.column.alias !== null &&
      output.reference &&
      sameReference(output.reference, reference)
    ) {
      return index;
    }

    index += 1;
  }

  return null;
}

/**
 * The query a flow writes: one `SELECT` with a part for each step. A step
 * that does not fit, such as a filter on a column that is gone, is written
 * as it is and fails the query's check.
 */
export function queryOfFlow(
  flow: Flow,
  collections: readonly QueryCollection[],
): Query {
  const summaries = flow.group?.summaries ?? [];
  const outputs = outputsOf(flow, collections);

  function sourceReference(reference: FlowReference): Expression {
    if (reference.type === 'summary') {
      const summary = summaries[reference.index];

      return summary ? summaryExpression(summary) : none;
    }

    return reference;
  }

  // After a group, a named summary is read by its name.
  function groupReference(reference: FlowReference): Expression {
    const index = namedOutput(outputs, reference);

    if (reference.type === 'summary' && index !== null) {
      return { type: 'output', index };
    }

    return sourceReference(reference);
  }

  const joins: Join[] = flow.joins.map((join) => ({
    type: join.keepUnmatched ? 'left' : 'inner',
    source: {
      type: 'collection',
      key: join.key,
      alias: join.alias,
      collectionId: join.collectionId,
    },
    on: linkExpression(join),
  }));

  return {
    distinct: false,
    columns: outputs.map((output) => output.column),
    from: {
      source: {
        type: 'collection',
        key: flow.source.key,
        alias: flow.source.alias,
        collectionId: flow.source.collectionId,
      },
      joins,
    },
    where: filterExpression(flow.filter, sourceReference),
    groupBy: flow.group?.by ?? [],
    having: filterExpression(flow.groupFilter, groupReference),
    orderBy: (flow.sort ?? []).map((ordering) => ({
      expression: groupReference(ordering.reference),
      direction: ordering.direction,
    })),
    limit: flow.limit ? valueExpression(flow.limit.count) : null,
    offset: flow.limit?.skip ? valueExpression(flow.limit.skip) : null,
  };
}
