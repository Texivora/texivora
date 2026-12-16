import type { QueryCollection } from '../collections';
import type { FlowJoinChoice } from './choices';
import { columnsAt } from './columns';
import { flowSources, nextSourceKey } from './steps';
import type { Flow, FlowStep, FlowStepKind } from './types';

/** A new flow: every row of a collection. */
export function startFlow(collectionId: string): Flow {
  return {
    source: { key: 's1', collectionId, alias: null },
    joins: [],
    filter: null,
    group: null,
    groupFilter: null,
    sort: null,
    columns: null,
    limit: null,
  };
}

// A collection the flow already reads needs a name of its own.
function aliasFor(
  flow: Flow,
  collections: readonly QueryCollection[],
  collectionId: string,
) {
  const collection = collections.find(
    (candidate) => candidate.id === collectionId,
  );
  const sources = flowSources(flow);
  const taken = new Set([
    ...collections.map((candidate) => candidate.slug),
    ...sources.flatMap((source) => (source.alias ? [source.alias] : [])),
  ]);

  if (
    !collection ||
    sources.every((source) => source.collectionId !== collectionId)
  ) {
    return null;
  }

  for (let number = 2; ; number += 1) {
    const alias = `${collection.slug}_${number}`;

    if (!taken.has(alias)) {
      return alias;
    }
  }
}

/** The flow with a collection joined along a link, at a join's place. */
export function addJoin(
  flow: Flow,
  collections: readonly QueryCollection[],
  choice: FlowJoinChoice,
  index = flow.joins.length,
): Flow {
  const joins = [...flow.joins];
  joins.splice(index, 0, {
    key: nextSourceKey(flow),
    collectionId: choice.collectionId,
    alias: aliasFor(flow, collections, choice.collectionId),
    to: choice.to,
    field: choice.field,
    direction: choice.direction,
    keepUnmatched: false,
  });

  return { ...flow, joins };
}

/**
 * The flow with a new step of a kind, ready to fill in: a group counts
 * rows, Columns keeps every column that reaches it and Limit keeps ten.
 */
export function addStep(
  flow: Flow,
  collections: readonly QueryCollection[],
  kind: Exclude<FlowStepKind, 'source' | 'join'>,
): Flow {
  switch (kind) {
    case 'filter':
    case 'groupFilter':
      return { ...flow, [kind]: { match: 'all', conditions: [] } };
    case 'group':
      return {
        ...flow,
        group: {
          by: [],
          summaries: [{ function: 'count', column: null, name: 'Count' }],
        },
      };
    case 'sort':
      return { ...flow, sort: [] };
    case 'columns':
      return {
        ...flow,
        columns: columnsAt(flow, collections, { kind: 'columns' }).map(
          (column) => ({
            type: 'reference',
            reference: column.reference,
            name: null,
          }),
        ),
      };
    case 'limit':
      return {
        ...flow,
        limit: { count: { type: 'value', value: 10 }, skip: null },
      };
  }
}

/**
 * The flow without a step. Steps after it that used it stay, and the
 * check marks them.
 */
export function removeStep(flow: Flow, step: FlowStep): Flow {
  if (step.kind === 'source') {
    return flow;
  }

  if (step.kind === 'join') {
    return {
      ...flow,
      joins: flow.joins.filter((_join, index) => index !== step.index),
    };
  }

  if (step.kind === 'group') {
    return { ...flow, group: null, groupFilter: null };
  }

  return { ...flow, [step.kind]: null };
}
