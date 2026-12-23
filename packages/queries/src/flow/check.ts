import type { QueryCollection } from '../collections';
import { operatorsFor } from './choices';
import {
  columnsAt,
  type FlowColumnChoice,
  flowColumn,
  sourceColumn,
  summaryType,
} from './columns';
import { flowSources, sameReference } from './steps';
import type {
  Flow,
  FlowFilter,
  FlowReference,
  FlowStep,
  FlowValue,
} from './types';

/** Why a step no longer fits, and so what to fix. */
export type FlowProblem = { step: FlowStep; message: string };

const operatorNames: Record<string, string> = {
  contains: 'contain text',
  starts: 'start with text',
  ends: 'end with text',
};

function reaches(choices: FlowColumnChoice[], reference: FlowReference) {
  return choices.some((choice) => sameReference(choice.reference, reference));
}

// A column that is gone or does not reach the step is named by what the
// flow knew of it.
function missing(
  flow: Flow,
  collections: readonly QueryCollection[],
  reference: FlowReference,
) {
  const known = flowColumn(flow, collections, reference);

  return known
    ? `${known.name} does not reach this step.`
    : 'A column this step uses is gone.';
}

function isCount(value: FlowValue) {
  return (
    value.type === 'parameter' ||
    (value.type === 'value' &&
      typeof value.value === 'number' &&
      Number.isInteger(value.value) &&
      value.value >= 0)
  );
}

function filterProblem(
  flow: Flow,
  collections: readonly QueryCollection[],
  step: FlowStep,
  filter: FlowFilter,
) {
  const choices = columnsAt(flow, collections, step);

  if (filter.conditions.length === 0) {
    return 'Add a condition.';
  }

  for (const condition of filter.conditions) {
    if (!reaches(choices, condition.reference)) {
      return missing(flow, collections, condition.reference);
    }

    const column = flowColumn(flow, collections, condition.reference);

    if (!column) {
      return 'A column this step uses is gone.';
    }

    if (!operatorsFor(column.type).includes(condition.operator)) {
      return `${column.name} cannot ${operatorNames[condition.operator] ?? 'be compared this way'}.`;
    }

    const needsValue =
      condition.operator !== 'empty' && condition.operator !== 'filled';

    if (needsValue && !condition.value) {
      return `Choose what ${column.name} is compared with.`;
    }

    const value = condition.value;

    if (
      needsValue &&
      value?.type === 'value' &&
      column.field?.type === 'choice' &&
      !column.field.options.includes(String(value.value))
    ) {
      return `${String(value.value)} is not an option of ${column.name}.`;
    }
  }

  return null;
}

function joinProblem(
  flow: Flow,
  collections: readonly QueryCollection[],
  index: number,
) {
  const join = flow.joins[index];
  const sources = flowSources(flow).slice(0, index + 1);
  const to = sources.find((source) => source.key === join?.to);

  if (!join || !to) {
    return 'The collection this join links to is no longer in the flow.';
  }

  const holder = join.direction === 'out' ? to : join;
  const pointedAt = join.direction === 'out' ? join : to;
  const field = collections
    .find((collection) => collection.id === holder.collectionId)
    ?.fields.find((candidate) => candidate.id === join.field);

  if (!collections.some((collection) => collection.id === join.collectionId)) {
    return 'This collection was deleted. Remove the join.';
  }

  if (
    field?.type !== 'reference' ||
    field.collectionId !== pointedAt.collectionId
  ) {
    return 'The reference field this join follows is gone.';
  }

  return null;
}

function groupProblem(flow: Flow, collections: readonly QueryCollection[]) {
  const group = flow.group;

  if (!group) {
    return null;
  }

  const choices = columnsAt(flow, collections, { kind: 'group' });

  if (group.by.length === 0 && group.summaries.length === 0) {
    return 'Choose columns to group by or a summary.';
  }

  for (const column of group.by) {
    if (!reaches(choices, column)) {
      return missing(flow, collections, column);
    }
  }

  for (const summary of group.summaries) {
    if (summary.column === null) {
      continue;
    }

    if (!reaches(choices, summary.column)) {
      return missing(flow, collections, summary.column);
    }

    const column = sourceColumn(flow, collections, summary.column);
    const type = summaryType(flow, collections, summary);

    if (
      (summary.function === 'sum' || summary.function === 'avg') &&
      column?.type !== 'number'
    ) {
      return `Only numbers can be added up, and ${column?.name ?? 'this column'} is not one.`;
    }

    if (
      (summary.function === 'min' || summary.function === 'max') &&
      type !== 'number' &&
      type !== 'date' &&
      type !== 'datetime'
    ) {
      return `Only numbers and dates have a lowest and highest, and ${column?.name ?? 'this column'} is not one.`;
    }
  }

  return null;
}

function sortProblem(flow: Flow, collections: readonly QueryCollection[]) {
  if (!flow.sort) {
    return null;
  }

  const choices = columnsAt(flow, collections, { kind: 'sort' });

  if (flow.sort.length === 0) {
    return 'Choose a column to sort by.';
  }

  const gone = flow.sort.find(
    (ordering) => !reaches(choices, ordering.reference),
  );

  return gone ? missing(flow, collections, gone.reference) : null;
}

function columnsProblem(flow: Flow, collections: readonly QueryCollection[]) {
  if (!flow.columns) {
    return null;
  }

  const choices = columnsAt(flow, collections, { kind: 'columns' });
  const names = new Set<string>();

  if (flow.columns.length === 0) {
    return 'Choose the columns to keep.';
  }

  for (const column of flow.columns) {
    if (column.type === 'all') {
      if (flow.group) {
        return 'After a group, choose its columns and summaries one by one.';
      }

      if (
        column.source !== null &&
        flowSources(flow).every((source) => source.key !== column.source)
      ) {
        return 'A collection this step uses is no longer in the flow.';
      }

      continue;
    }

    if (!reaches(choices, column.reference)) {
      return missing(flow, collections, column.reference);
    }

    const shown = flowColumn(flow, collections, column.reference);
    const name = (column.name ?? shown?.name ?? '').toLowerCase();

    if (names.has(name)) {
      return `Two columns are called ${column.name ?? shown?.name}. Rename one.`;
    }

    names.add(name);
  }

  return null;
}

function limitProblem(flow: Flow) {
  if (!flow.limit) {
    return null;
  }

  if (
    !isCount(flow.limit.count) ||
    (flow.limit.skip && !isCount(flow.limit.skip))
  ) {
    return 'Use a whole number of rows.';
  }

  return null;
}

/**
 * What no longer fits in a flow, by step: a column a step uses that is gone
 * or does not reach it, a link that is broken, or a step left unfinished.
 */
export function checkFlow(
  flow: Flow,
  collections: readonly QueryCollection[],
): FlowProblem[] {
  const problems: FlowProblem[] = [];

  function add(step: FlowStep, message: string | null) {
    if (message) {
      problems.push({ step, message });
    }
  }

  if (
    !collections.some(
      (collection) => collection.id === flow.source.collectionId,
    )
  ) {
    add({ kind: 'source' }, 'This collection was deleted. Choose another.');
  }

  flow.joins.forEach((_join, index) => {
    add({ kind: 'join', index }, joinProblem(flow, collections, index));
  });

  if (flow.filter) {
    add(
      { kind: 'filter' },
      filterProblem(flow, collections, { kind: 'filter' }, flow.filter),
    );
  }

  add({ kind: 'group' }, groupProblem(flow, collections));

  if (flow.groupFilter) {
    add(
      { kind: 'groupFilter' },
      filterProblem(
        flow,
        collections,
        { kind: 'groupFilter' },
        flow.groupFilter,
      ),
    );
  }

  add({ kind: 'sort' }, sortProblem(flow, collections));
  add({ kind: 'columns' }, columnsProblem(flow, collections));
  add({ kind: 'limit' }, limitProblem(flow));

  return problems;
}
