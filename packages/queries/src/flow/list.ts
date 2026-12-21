import type { Flow, FlowCondition, FlowOrdering } from './types';

/**
 * Whether a list's panel can show and edit a flow: the items of one
 * collection, kept by conditions that must all hold, sorted by one column
 * and limited to a number without skipping any. Other flows are edited on
 * the Data page.
 */
export function isListFlow(flow: Flow) {
  return (
    flow.joins.length === 0 &&
    flow.group === null &&
    flow.groupFilter === null &&
    flow.columns === null &&
    (flow.filter === null || flow.filter.match === 'all') &&
    (flow.sort === null || flow.sort.length <= 1) &&
    (flow.limit === null ||
      (flow.limit.skip === null && flow.limit.count.type === 'value'))
  );
}

/** The flow sorted by one column, or in the order items are stored. */
export function sortList(flow: Flow, ordering: FlowOrdering | null): Flow {
  return { ...flow, sort: ordering ? [ordering] : null };
}

/** The flow keeping only the items all `conditions` hold for. */
export function filterList(flow: Flow, conditions: FlowCondition[]): Flow {
  return {
    ...flow,
    filter: conditions.length > 0 ? { match: 'all', conditions } : null,
  };
}

/** The flow showing at most `count` items, or all of them. */
export function limitList(flow: Flow, count: number | null): Flow {
  return {
    ...flow,
    limit:
      count === null
        ? null
        : { count: { type: 'value', value: count }, skip: null },
  };
}

/** How many items a list flow shows at most, or `null` for all. */
export function listLimit(flow: Flow) {
  const count = flow.limit?.count;

  return count?.type === 'value' && typeof count.value === 'number'
    ? count.value
    : null;
}
