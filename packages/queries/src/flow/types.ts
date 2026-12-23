import type { ColumnReference, QueryValue } from '../tree';

/**
 * A query as the visual builder draws it: a flow of steps in the order SQL
 * runs them, each turning into one part of a single `SELECT`. Steps that
 * are `null` are not in the flow.
 */

/** A value a step compares with: written out, a parameter, or today's date. */
export type FlowValue =
  | { type: 'value'; value: QueryValue }
  | { type: 'parameter'; name: string }
  | { type: 'today' };

/** A column a step reads: a source's, or a summary of the group step. */
export type FlowReference =
  | ColumnReference
  | { type: 'summary'; index: number };

/**
 * How a condition compares: as SQL does, or by text it contains, starts
 * or ends with, or by whether there is a value at all.
 */
export type FlowOperator =
  | '='
  | '!='
  | '>'
  | '>='
  | '<'
  | '<='
  | 'contains'
  | 'starts'
  | 'ends'
  | 'empty'
  | 'filled';

/** One condition. Only `empty` and `filled` have no value. */
export type FlowCondition = {
  reference: FlowReference;
  operator: FlowOperator;
  value: FlowValue | null;
};

/** Conditions that must all hold, or of which any may. */
export type FlowFilter = { match: 'all' | 'any'; conditions: FlowCondition[] };

/** Where rows come from, by the key the query knows it by. */
export type FlowSource = {
  key: string;
  collectionId: string;
  alias: string | null;
};

/**
 * A collection joined along a reference field. `out` follows a field of
 * the earlier source to the item it points at; `in` finds the items whose
 * field points at the earlier source's.
 */
export type FlowJoin = FlowSource & {
  /** The key of the earlier source it links to. */
  to: string;
  field: string;
  direction: 'out' | 'in';
  /** Whether rows of the earlier source without a match stay. */
  keepUnmatched: boolean;
};

export type FlowSummaryFunction = 'count' | 'sum' | 'avg' | 'min' | 'max';

/** A summary of each group, such as the count of its rows. */
export type FlowSummary = {
  function: FlowSummaryFunction;
  /** The column it sums up; `null` counts rows. */
  column: ColumnReference | null;
  /** The name it is shown with, or `null` to show it as written. */
  name: string | null;
};

export type FlowGroup = { by: ColumnReference[]; summaries: FlowSummary[] };

export type FlowOrdering = {
  reference: FlowReference;
  direction: 'asc' | 'desc';
};

/** A column of the result: every column of a source or all, or one. */
export type FlowColumn =
  | { type: 'all'; source: string | null }
  | { type: 'reference'; reference: FlowReference; name: string | null };

export type FlowLimit = { count: FlowValue; skip: FlowValue | null };

export type Flow = {
  source: FlowSource;
  joins: FlowJoin[];
  filter: FlowFilter | null;
  group: FlowGroup | null;
  /** The filter after a group, on its columns and summaries. */
  groupFilter: FlowFilter | null;
  sort: FlowOrdering[] | null;
  /** Without a Columns step, every column, or a group's and its summaries. */
  columns: FlowColumn[] | null;
  limit: FlowLimit | null;
};

/** The kinds of step, in the order they run. */
export const flowStepKinds = [
  'source',
  'join',
  'filter',
  'group',
  'groupFilter',
  'sort',
  'columns',
  'limit',
] as const;

export type FlowStepKind = (typeof flowStepKinds)[number];

/** A step of a flow: its kind, and which join for joins. */
export type FlowStep =
  | { kind: 'join'; index: number }
  | { kind: Exclude<FlowStepKind, 'join'> };
