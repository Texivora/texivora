import pluralize from 'pluralize';
import type { ColumnType, QueryCollection } from '../collections';
import { flowColumn, isDateType, sourceLabel, summaryName } from './columns';
import { expandAll, flowSources } from './steps';
import type {
  Flow,
  FlowColumn,
  FlowCondition,
  FlowFilter,
  FlowOrdering,
  FlowStep,
  FlowValue,
} from './types';

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const alphabetical = new Set<ColumnType>(['text', 'long-text', 'choice']);

/** Items as people list them: "a", "a and b", "a, b and c". */
export function listWords(items: string[]) {
  if (items.length <= 1) {
    return items[0] ?? '';
  }

  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function shortList(items: string[]) {
  if (items.length <= 4) {
    return listWords(items);
  }

  return listWords([...items.slice(0, 3), `${items.length - 3} more`]);
}

function dateWords(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);

  if (!match) {
    return null;
  }

  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );

  return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

/** A value as a condition reads it: “text”, a date, yes or a parameter. */
export function valueWords(value: FlowValue | null, type: ColumnType) {
  if (!value) {
    return '…';
  }

  if (value.type === 'parameter') {
    return `:${value.name}`;
  }

  if (value.type === 'today') {
    return 'today';
  }

  const written = value.value;

  if (written === null) {
    return 'empty';
  }

  if (type === 'boolean') {
    return written === true || written === 1 ? 'yes' : 'no';
  }

  if (typeof written === 'string') {
    const date = isDateType(type) ? dateWords(written) : null;

    return date ?? `“${written}”`;
  }

  return String(written);
}

/** How a condition compares, in words that fit the column's type. */
export function operatorWords(
  operator: FlowCondition['operator'],
  type: ColumnType,
) {
  const dates = isDateType(type);

  switch (operator) {
    case '=':
      return 'is';
    case '!=':
      return 'is not';
    case '>':
      return dates ? 'is after' : 'is more than';
    case '>=':
      return dates ? 'is on or after' : 'is at least';
    case '<':
      return dates ? 'is before' : 'is less than';
    case '<=':
      return dates ? 'is on or before' : 'is at most';
    case 'contains':
      return 'contains';
    case 'starts':
      return 'starts with';
    case 'ends':
      return 'ends with';
    case 'empty':
      return 'is empty';
    case 'filled':
      return 'is not empty';
  }
}

function conditionWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  condition: FlowCondition,
) {
  const column = flowColumn(flow, collections, condition.reference);
  const type = column?.type ?? 'unknown';
  const name = column?.name ?? 'A removed column';
  const operator = operatorWords(condition.operator, type);

  if (condition.operator === 'empty' || condition.operator === 'filled') {
    return `${name} ${operator}`;
  }

  return `${name} ${operator} ${valueWords(condition.value, type)}`;
}

function filterWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  filter: FlowFilter,
) {
  if (filter.conditions.length === 0) {
    return 'Choose a condition';
  }

  return filter.conditions
    .map((condition) => conditionWords(flow, collections, condition))
    .join(filter.match === 'all' ? ' and ' : ' or ');
}

function orderingWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  ordering: FlowOrdering,
) {
  const column = flowColumn(flow, collections, ordering.reference);
  const ascending = ordering.direction === 'asc';

  if (
    ordering.reference.type === 'column' &&
    ordering.reference.column === 'created_at' &&
    flowSources(flow).length === 1
  ) {
    return ascending ? 'Oldest first' : 'Newest first';
  }

  const name = column?.name ?? 'A removed column';
  const type = column?.type ?? 'unknown';

  if (alphabetical.has(type)) {
    return `${name}, ${ascending ? 'A to Z' : 'Z to A'}`;
  }

  if (isDateType(type)) {
    return `${name}, ${ascending ? 'oldest first' : 'newest first'}`;
  }

  if (type === 'number') {
    return `${name}, ${ascending ? 'lowest first' : 'highest first'}`;
  }

  if (type === 'boolean') {
    return `${name}, ${ascending ? 'no first' : 'yes first'}`;
  }

  return `${name}, ${ascending ? 'ascending' : 'descending'}`;
}

function columnWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  column: FlowColumn,
) {
  if (column.type === 'all') {
    return column.source === null
      ? 'All columns'
      : `All of ${sourceLabel(flow, collections, column.source)}`;
  }

  const name =
    flowColumn(flow, collections, column.reference)?.name ?? 'A removed column';

  return column.name && column.name !== name
    ? `${name} as ${column.name}`
    : name;
}

function countWords(value: FlowValue) {
  if (value.type === 'parameter') {
    return `:${value.name}`;
  }

  if (value.type === 'today') {
    return 'today';
  }

  return String(value.value);
}

function joinWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  index: number,
) {
  const join = flow.joins[index];

  if (!join) {
    return '';
  }

  const holder = flowSources(flow).find((source) =>
    join.direction === 'out' ? source.key === join.to : source.key === join.key,
  );
  const field = collections
    .find((collection) => collection.id === holder?.collectionId)
    ?.fields.find((candidate) => candidate.id === join.field);
  const linked = `${sourceLabel(flow, collections, join.key)}, by ${field?.name ?? 'a removed field'}`;

  return join.keepUnmatched
    ? `${linked}, keeping ${sourceLabel(flow, collections, join.to)} without one`
    : linked;
}

/** What a step does, in plain words, such as "Price is more than 10". */
export function stepWords(
  flow: Flow,
  collections: readonly QueryCollection[],
  step: FlowStep,
) {
  switch (step.kind) {
    case 'source':
      return sourceLabel(flow, collections, flow.source.key);
    case 'join':
      return joinWords(flow, collections, step.index);
    case 'filter':
      return flow.filter ? filterWords(flow, collections, flow.filter) : '';
    case 'groupFilter':
      return flow.groupFilter
        ? filterWords(flow, collections, flow.groupFilter)
        : '';

    case 'group': {
      if (!flow.group) {
        return '';
      }

      const by = flow.group.by.map(
        (column) =>
          flowColumn(flow, collections, column)?.name ?? 'A removed column',
      );
      const summaries = flow.group.summaries.map((summary) =>
        summaryName(flow, collections, summary),
      );
      const grouped = by.length ? `By ${listWords(by)}` : 'All rows';

      return summaries.length
        ? `${grouped}, with ${listWords(summaries)}`
        : grouped;
    }

    case 'sort':
      return flow.sort?.length
        ? flow.sort
            .map((ordering) => orderingWords(flow, collections, ordering))
            .join(', then ')
        : 'Choose a column';
    case 'columns':
      return flow.columns?.length
        ? shortList(
            flow.columns.map((column) =>
              columnWords(flow, collections, column),
            ),
          )
        : 'Choose columns';

    case 'limit': {
      if (!flow.limit) {
        return '';
      }

      const { count, skip } = flow.limit;
      const after = skip ? ` after ${countWords(skip)}` : '';

      if (count.type === 'value' && count.value === 1) {
        return skip ? `One row after ${countWords(skip)}` : 'First row';
      }

      return `First ${countWords(count)} rows${after}`;
    }
  }
}

/** The step's kind, as its node is titled. */
export function stepTitle(step: FlowStep) {
  switch (step.kind) {
    case 'source':
      return 'Source';
    case 'join':
      return 'Join';
    case 'filter':
      return 'Filter';
    case 'group':
      return 'Group';
    case 'groupFilter':
      return 'Filter after group';
    case 'sort':
      return 'Sort';
    case 'columns':
      return 'Columns';
    case 'limit':
      return 'Limit';
  }
}

/** Whether a flow returns one row: its limit is First row. */
export function isOneRow(flow: Flow) {
  const count = flow.limit?.count;

  return count?.type === 'value' && count.value === 1;
}

function columnCount(flow: Flow, collections: readonly QueryCollection[]) {
  if (flow.columns?.length) {
    return flow.columns.reduce(
      (total, column) =>
        total +
        (column.type === 'all'
          ? expandAll(flow, collections, column.source).length
          : 1),
      0,
    );
  }

  if (flow.group) {
    return flow.group.by.length + flow.group.summaries.length;
  }

  return expandAll(flow, collections, null).length;
}

/**
 * What a flow returns, as its last node says: "List of Posts, 5 columns"
 * or "One Post".
 */
export function resultWords(
  flow: Flow,
  collections: readonly QueryCollection[],
) {
  const name = sourceLabel(flow, collections, flow.source.key);

  if (isOneRow(flow)) {
    return `One ${pluralize.singular(name)}`;
  }

  const count = columnCount(flow, collections);

  return `List of ${name}, ${count} ${count === 1 ? 'column' : 'columns'}`;
}
