import type { QueryCollection } from '../collections';
import { printQuery } from '../display';
import { cutFlow, flowSteps } from './steps';
import type { Flow } from './types';
import { queryOfFlow } from './write';

/** The SQL a flow writes, naming collections and fields as they are now. */
export function flowSql(flow: Flow, collections: readonly QueryCollection[]) {
  return printQuery(queryOfFlow(flow, collections), collections);
}

/** For each step, the SQL of the rows that reach the end of it. */
export function stepSql(flow: Flow, collections: readonly QueryCollection[]) {
  return flowSteps(flow).map((step) =>
    flowSql(cutFlow(flow, step), collections),
  );
}
