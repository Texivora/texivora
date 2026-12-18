import type { ColumnType } from './collections';

/**
 * A function a query may call. Its result has a type of its own, or the
 * type of its first or second argument, as `coalesce` and `iif` do.
 */
export type QueryFunction = {
  name: string;
  /** Whether it sums up a group of rows, as `count` does. */
  aggregate: boolean;
  fewest: number;
  most: number;
  result: ColumnType | 'first' | 'second';
};

// Only functions that read values and cannot make huge ones or reach
// outside the query: no `printf`, `randomblob`, `load_extension` or
// `sqlite_` functions.
const allowed: QueryFunction[] = [
  { name: 'count', aggregate: true, fewest: 1, most: 1, result: 'number' },
  { name: 'sum', aggregate: true, fewest: 1, most: 1, result: 'number' },
  { name: 'total', aggregate: true, fewest: 1, most: 1, result: 'number' },
  { name: 'avg', aggregate: true, fewest: 1, most: 1, result: 'number' },
  { name: 'min', aggregate: true, fewest: 1, most: 1, result: 'first' },
  { name: 'max', aggregate: true, fewest: 1, most: 1, result: 'first' },
  { name: 'group_concat', aggregate: true, fewest: 1, most: 2, result: 'text' },
  { name: 'min', aggregate: false, fewest: 2, most: 16, result: 'first' },
  { name: 'max', aggregate: false, fewest: 2, most: 16, result: 'first' },
  { name: 'abs', aggregate: false, fewest: 1, most: 1, result: 'number' },
  { name: 'coalesce', aggregate: false, fewest: 2, most: 16, result: 'first' },
  { name: 'ifnull', aggregate: false, fewest: 2, most: 2, result: 'first' },
  { name: 'iif', aggregate: false, fewest: 3, most: 3, result: 'second' },
  { name: 'nullif', aggregate: false, fewest: 2, most: 2, result: 'first' },
  { name: 'length', aggregate: false, fewest: 1, most: 1, result: 'number' },
  { name: 'lower', aggregate: false, fewest: 1, most: 1, result: 'text' },
  { name: 'upper', aggregate: false, fewest: 1, most: 1, result: 'text' },
  { name: 'trim', aggregate: false, fewest: 1, most: 2, result: 'text' },
  { name: 'ltrim', aggregate: false, fewest: 1, most: 2, result: 'text' },
  { name: 'rtrim', aggregate: false, fewest: 1, most: 2, result: 'text' },
  { name: 'substr', aggregate: false, fewest: 2, most: 3, result: 'text' },
  { name: 'substring', aggregate: false, fewest: 2, most: 3, result: 'text' },
  { name: 'replace', aggregate: false, fewest: 3, most: 3, result: 'text' },
  { name: 'instr', aggregate: false, fewest: 2, most: 2, result: 'number' },
  { name: 'round', aggregate: false, fewest: 1, most: 2, result: 'number' },
  { name: 'sign', aggregate: false, fewest: 1, most: 1, result: 'number' },
  { name: 'typeof', aggregate: false, fewest: 1, most: 1, result: 'text' },
  { name: 'date', aggregate: false, fewest: 0, most: 8, result: 'date' },
  { name: 'time', aggregate: false, fewest: 0, most: 8, result: 'text' },
  {
    name: 'datetime',
    aggregate: false,
    fewest: 0,
    most: 8,
    result: 'datetime',
  },
  { name: 'julianday', aggregate: false, fewest: 0, most: 8, result: 'number' },
  { name: 'unixepoch', aggregate: false, fewest: 0, most: 8, result: 'number' },
  { name: 'strftime', aggregate: false, fewest: 1, most: 8, result: 'text' },
];

/** The names of the functions a query may call, for completion. */
export const queryFunctionNames = [
  ...new Set(allowed.map((entry) => entry.name)),
];

/** The function a name means with this many arguments, if it is allowed. */
export function findFunction(name: string, argumentCount: number) {
  const wanted = name.toLowerCase();

  return allowed.find(
    (entry) =>
      entry.name === wanted &&
      argumentCount >= entry.fewest &&
      argumentCount <= entry.most,
  );
}

/** Whether any allowed function has this name, whatever its arguments. */
export function isFunctionName(name: string) {
  return queryFunctionNames.includes(name.toLowerCase());
}
