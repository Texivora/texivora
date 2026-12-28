import type { QueryCollection } from './collections';
import { printQuery } from './display';
import { type ParsedQuery, parseQuery } from './parse';
import type { Query } from './tree';

/** JSON with every object's keys in order, so equal trees read the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .toSorted(([first], [second]) => (first < second ? -1 : 1));

    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
}

/**
 * Whether a value is a `*` as the parser makes it, with nothing else in it. One
 * with more is left as it is, so it never reads back as itself.
 */
function isAll(value: unknown): value is { type: 'all'; columns: unknown[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'all' &&
    'source' in value &&
    (value.source === null || typeof value.source === 'string') &&
    'columns' in value &&
    Array.isArray(value.columns) &&
    Object.keys(value).length === 3
  );
}

/** A query tree with the columns that each `*` stands for named one by one. */
function listed(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.flatMap((item) =>
      isAll(item)
        ? item.columns.map((expression) => ({
            type: 'expression',
            expression,
            alias: null,
          }))
        : [listed(item)],
    );
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, listed(entry)]),
    );
  }

  return value;
}

function refuse(message: string): ParsedQuery {
  return { query: null, problem: { message, from: 0, to: 0 } };
}

/**
 * Checks a query tree that was stored or sent, such as a variable's. The
 * tree is printed as SQL and read back with the same checks as typed text,
 * and is accepted only when it reads back as itself. So a stored tree can
 * only be one the parser makes: one `SELECT` over these collections, with
 * nothing a check would refuse.
 *
 * A `*` means the fields the collection had when the query was checked. Once
 * the collection has others too, or has them in another order, the query comes
 * back with those columns named one by one.
 */
export function readStoredQuery(
  value: unknown,
  collections: readonly QueryCollection[],
): ParsedQuery {
  let text: string;

  try {
    text = printQuery(value as Query, collections);
  } catch {
    return refuse('This query is not one Texivora can read.');
  }

  const parsed = parseQuery(text, collections);

  if (!parsed.query) {
    return parsed;
  }

  if (canonical(listed(parsed.query)) !== canonical(listed(value))) {
    return refuse(
      'This query reads differently with the collections as they are now. Open it and save it again.',
    );
  }

  return parsed;
}
