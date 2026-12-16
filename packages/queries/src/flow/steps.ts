import { collectionColumns, type QueryCollection } from '../collections';
import type { ColumnReference, Expression } from '../tree';
import {
  type Flow,
  type FlowReference,
  type FlowSource,
  type FlowStep,
  type FlowSummary,
  flowStepKinds,
} from './types';

/** The flow's sources in order: the first, then each join's. */
export function flowSources(flow: Flow): FlowSource[] {
  return [flow.source, ...flow.joins];
}

/** The steps a flow has, in the order they run. */
export function flowSteps(flow: Flow): FlowStep[] {
  return [
    { kind: 'source' },
    ...flow.joins.map((_join, index) => ({ kind: 'join' as const, index })),
    ...(flow.filter ? [{ kind: 'filter' as const }] : []),
    ...(flow.group ? [{ kind: 'group' as const }] : []),
    ...(flow.groupFilter ? [{ kind: 'groupFilter' as const }] : []),
    ...(flow.sort ? [{ kind: 'sort' as const }] : []),
    ...(flow.columns ? [{ kind: 'columns' as const }] : []),
    ...(flow.limit ? [{ kind: 'limit' as const }] : []),
  ];
}

/** A step's ID, unique in its flow, such as `filter` or `join-1`. */
export function flowStepId(step: FlowStep) {
  return step.kind === 'join' ? `join-${step.index}` : step.kind;
}

/** Where a step runs: its kind's place, then a join's own. */
export function flowStepOrder(step: FlowStep) {
  const place = flowStepKinds.indexOf(step.kind);

  return step.kind === 'join' ? place + step.index / 1000 : place;
}

/** The flow up to and including a step, as the rows at that point. */
export function cutFlow(flow: Flow, step: FlowStep): Flow {
  const end = flowStepOrder(step);

  function keeps(kind: FlowStep['kind']) {
    return flowStepKinds.indexOf(kind) <= end;
  }

  return {
    source: flow.source,
    joins: flow.joins.filter(
      (_join, index) => flowStepOrder({ kind: 'join', index }) <= end,
    ),
    filter: keeps('filter') ? flow.filter : null,
    group: keeps('group') ? flow.group : null,
    groupFilter: keeps('groupFilter') ? flow.groupFilter : null,
    sort: keeps('sort') ? flow.sort : null,
    columns: keeps('columns') ? flow.columns : null,
    limit: keeps('limit') ? flow.limit : null,
  };
}

/** The collection a source of the flow reads. */
export function sourceCollection(
  flow: Flow,
  collections: readonly QueryCollection[],
  key: string,
) {
  const source = flowSources(flow).find((candidate) => candidate.key === key);

  return source
    ? collections.find((collection) => collection.id === source.collectionId)
    : undefined;
}

/** The columns `*` stands for: a source's, or every source's in order. */
export function expandAll(
  flow: Flow,
  collections: readonly QueryCollection[],
  key: string | null,
): ColumnReference[] {
  return flowSources(flow)
    .filter((source) => key === null || source.key === key)
    .flatMap((source) => {
      const collection = collections.find(
        (candidate) => candidate.id === source.collectionId,
      );

      return collection
        ? collectionColumns(collection).map((column) => ({
            type: 'column' as const,
            source: source.key,
            column: column.id,
          }))
        : [];
    });
}

/** A summary as SQL writes it, such as `count(*)` or `sum(price)`. */
export function summaryExpression(summary: FlowSummary): Expression {
  if (summary.column === null) {
    return { type: 'count-all' };
  }

  return {
    type: 'function',
    name: summary.function,
    distinct: false,
    args: [summary.column],
  };
}

export function sameColumn(left: ColumnReference, right: ColumnReference) {
  return left.source === right.source && left.column === right.column;
}

export function sameReference(left: FlowReference, right: FlowReference) {
  if (left.type === 'summary' || right.type === 'summary') {
    return (
      left.type === right.type &&
      left.type === 'summary' &&
      right.type === 'summary' &&
      left.index === right.index
    );
  }

  return sameColumn(left, right);
}

/** The key the next source added to the flow gets. */
export function nextSourceKey(flow: Flow) {
  const numbers = flowSources(flow).map((source) =>
    Number(/^s(\d+)$/.exec(source.key)?.[1] ?? 0),
  );

  return `s${Math.max(0, ...numbers) + 1}`;
}
