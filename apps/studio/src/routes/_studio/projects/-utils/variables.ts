import { queryOptions } from '@tanstack/react-query';
import type {
  ScopedPage,
  Variable,
  VariableInput,
  VariableScope,
} from '@texivora/kernel';
import {
  type ColumnType,
  describeQuery,
  parseQuery,
  printQuery,
  type Query,
  type QueryCollection,
  type QueryColumn,
  quoteName,
} from '@texivora/queries';
import { getVariables } from '../../../../server/functions';
import type { VariableDraft } from '../../-utils/studio-session';
import type { ReadyPreview } from './query-preview';

export type SavedVariables = Awaited<ReturnType<typeof getVariables>>;

/** A value of a development row: text, a number, yes or no, or nothing. */
export type VariableCell = ReadyPreview['rows'][number][number];

/** What a variable holds on the canvas: its columns and development rows. */
export type VariableData = {
  columns: QueryColumn[];
  rows: VariableCell[][];
  /** Whether it is a list, or one row. */
  shape: 'list' | 'one';
};

/** A variable a page can link to, with the columns it returns now. */
export type LinkableVariable = {
  variable: Variable;
  columns: QueryColumn[];
  shape: 'list' | 'one';
};

/** The column a fixed value or a URL parameter is read by, in links. */
export const valueColumn = 'value';

export function variablesQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['variables', projectId],
    queryFn: () => getVariables({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** A variable's query as SQL, with today's names; empty when it has none. */
export function variableSql(
  variable: Variable | undefined,
  collections: readonly QueryCollection[],
) {
  if (variable?.source.type !== 'query') {
    return '';
  }

  // Saved trees were checked on write. Printing keeps their pinned columns
  // and exposes missing references for repair; reparsing is the editor's job.
  try {
    return printQuery(variable.source.query as Query, collections);
  } catch {
    return '';
  }
}

/** The query that lists every item of a collection. */
/** A name a variable can have, made from `text`, such as `blog_posts`. */
export function variableNameFrom(text: string) {
  const name = text
    .replaceAll(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^[^A-Za-z]+/, '')
    .slice(0, 36);

  return name || 'data';
}

export function allItemsSql(collection: QueryCollection) {
  return `SELECT * FROM ${quoteName(collection.slug)}`;
}

/** The value a variable's input is tried with on development data. */
export function inputSample(input: VariableInput | undefined) {
  if (!input) {
    return '';
  }

  return input.type === 'value' ? String(input.value) : input.sample;
}

/**
 * A variable's inputs as its draft or saved query has them, with each
 * parameter of `names` read from the address's search by default.
 */
export function variableInputs(
  variable: Variable | undefined,
  draft: VariableDraft | undefined,
  names: readonly string[],
): Record<string, VariableInput> {
  const saved = variable?.source.type === 'query' ? variable.source.inputs : {};
  const inputs = draft?.inputs ?? saved;

  return Object.fromEntries(
    names.map((name) => [
      name,
      inputs[name] ?? { type: 'search', name, sample: '' },
    ]),
  );
}

/** The type of a value a variable is fixed to. */
function valueType(value: unknown): ColumnType {
  if (typeof value === 'number') {
    return 'number';
  }

  return typeof value === 'boolean' ? 'boolean' : 'text';
}

/**
 * What a fixed value or a URL parameter holds on the canvas: one row with
 * the value, or the parameter's sample.
 */
export function plainVariableData(variable: Variable): VariableData | null {
  const { source } = variable;

  if (source.type === 'query') {
    return null;
  }

  const value = source.type === 'value' ? source.value : source.sample;

  return {
    columns: [
      {
        key: valueColumn,
        name: variable.name,
        type: valueType(value),
        field: null,
      },
    ],
    rows: [[value]],
    shape: 'one',
  };
}

/** The columns a variable's query returns, as far as it can be read. */
export function variableColumns(
  variable: Variable,
  sql: string,
  collections: readonly QueryCollection[],
) {
  const plain = plainVariableData(variable);

  if (plain) {
    return { columns: plain.columns, shape: plain.shape };
  }

  const parsed = parseQuery(sql, collections);

  if (!parsed.query) {
    return { columns: [], shape: 'list' as const };
  }

  const description = describeQuery(parsed.query, collections);

  return { columns: description.columns, shape: description.shape };
}

/** How a scope reads in short, such as "This page" or "2 apps, 1 page". */
export function scopeSummary(scope: VariableScope, page: ScopedPage) {
  if (scope.project) {
    return 'Whole project';
  }

  if (
    scope.apps.length === 0 &&
    scope.pages.length === 1 &&
    scope.pages[0] === page.id
  ) {
    return 'This page';
  }

  const parts = [
    scope.apps.length > 0 &&
      `${scope.apps.length} ${scope.apps.length === 1 ? 'app' : 'apps'}`,
    scope.pages.length > 0 &&
      `${scope.pages.length} ${scope.pages.length === 1 ? 'page' : 'pages'}`,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : 'No pages';
}
