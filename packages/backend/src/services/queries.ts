import { type ItemEnvironment, itemTitle } from '@texivora/kernel';
import {
  type ColumnType,
  type CompiledQuery,
  compileQuery,
  parseQuery,
  type Query,
  type QueryCollection,
  type QueryColumn,
  type QueryDescription,
  type QueryProblem,
} from '@texivora/queries';
import { type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer, Option } from 'effect';
import { Collections } from './collections';
import { Database } from './database';

/** The most rows a preview returns. */
export const maximumPreviewRows = 1000;
/** The most rows a published page's query returns. */
export const maximumPublishedRows = 1000;
/** The most items of a collection that get pages of their own. */
export const maximumItemPages = 1000;
/** How many items one statement reads a query for. */
const itemsPerStatement = 100;

/** The most data a query returns for all item pages together, as JSON. */
const maximumItemRowCharacters = 10_000_000;
/** The most steps of a visual query a preview counts the rows of. */
export const maximumPreviewSteps = 12;
const previewTime = '5 seconds';

export type QueryPreviewInput = {
  environment?: ItemEnvironment;
  query: string;
  /** Values to try the query's parameters with, by name. */
  parameters: Record<string, string>;
  /** Queries whose rows are counted, one for each step of a visual query. */
  steps: string[];
};

/**
 * What a query returns on the selected data: its first rows, or why it
 * cannot run. Counts are `null` for steps that do not run.
 */
export type QueryPreview =
  | { status: 'invalid'; problem: QueryProblem }
  | { status: 'failed'; message: string }
  | {
      status: 'ready';
      columns: QueryColumn[];
      rows: QueryCell[][];
      truncated: boolean;
      counts: (number | null)[];
    };

/**
 * A value of a result's row: text, a number, yes or no, or nothing. A link
 * stays the JSON text it is stored as.
 */
export type QueryCell = string | number | boolean | null;

/** What a published page's query returns, or why it cannot run. */
export type PublishedRows =
  | { status: 'failed'; message: string }
  | {
      status: 'ready';
      columns: QueryColumn[];
      shape: QueryDescription['shape'];
      rows: QueryCell[][];
    };

type Row = Record<string, unknown>;

const yes = new Set(['true', '1', 'yes']);
const no = new Set(['false', '0', 'no']);

/**
 * Draft values in the selected environment of this project's Backend,
 * while the actor may still design. Every statement remains scoped to
 * that project, part and environment, independently of the SQL text.
 */
function previewItems(
  projectId: string,
  partId: string,
  environment: ItemEnvironment,
  authorized: SQL,
) {
  return sql`SELECT item.id, item.collection_id, item.slug, item.created_at, item.updated_at, item.draft AS "values" FROM collection_items AS item WHERE item.application_id = ${projectId} AND item.environment = ${environment} AND item.deleted_at IS NULL AND EXISTS (SELECT 1 FROM project_collections AS collection WHERE collection.id = item.collection_id AND collection.application_id = ${projectId} AND collection.part_id = ${partId} AND collection.deleted_at IS NULL) AND ${authorized}`;
}

/**
 * Published values of this project's live items, and nothing else: no draft,
 * no development item and no item that was deleted or taken back. A draft
 * saved since does not change when an item says it was updated.
 */
function publishedItems(projectId: string, partId: string) {
  return sql`SELECT item.id, item.collection_id, item.slug, item.created_at, coalesce(item.published_at, item.updated_at) AS updated_at, item.published AS "values" FROM collection_items AS item WHERE item.application_id = ${projectId} AND item.environment = 'live' AND item.deleted_at IS NULL AND item.published IS NOT NULL AND EXISTS (SELECT 1 FROM project_collections AS collection WHERE collection.id = item.collection_id AND collection.application_id = ${projectId} AND collection.part_id = ${partId} AND collection.deleted_at IS NULL)`;
}

function statement(
  compiled: CompiledQuery,
  items: SQL,
  /** The parameters' values; SQL stands for itself, others are bound. */
  values: unknown[],
  around: (body: SQL) => SQL = (body) => body,
) {
  const body = sql.join(
    compiled.strings.flatMap((text, index) =>
      index < values.length
        ? [sql.raw(text), sql`${values[index]}`]
        : [sql.raw(text)],
    ),
    sql.raw(''),
  );
  const tables = compiled.tables.map((table) => sql.raw(`, ${table}`));

  return sql`WITH "items" AS (${items})${sql.join(tables, sql.raw(''))} ${around(body)}`;
}

// Values from the editor are text; numbers and yes or no are compared as
// what they are.
function parameterValue(value: string | undefined, type: ColumnType) {
  if (value === undefined || value.trim() === '') {
    return null;
  }

  if (type === 'number') {
    const number = Number(value);

    return Number.isFinite(number) ? number : value;
  }

  if (type === 'boolean' && yes.has(value.toLowerCase())) {
    return 1;
  }

  if (type === 'boolean' && no.has(value.toLowerCase())) {
    return 0;
  }

  return value;
}

function presentValue(value: unknown, type: ColumnType): QueryCell {
  if (type === 'boolean' && typeof value === 'number') {
    return value !== 0;
  }

  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  return String(value);
}

function presentRow(row: Row, columns: readonly QueryColumn[]) {
  return columns.map((column, index) =>
    presentValue(row[`c${index}`] ?? null, column.type),
  );
}

// SQLite says why a query failed; D1 wraps it in its own words.
function failure(cause: unknown) {
  const inner =
    cause instanceof Error && cause.cause instanceof Error
      ? cause.cause
      : cause;
  const reason =
    inner instanceof Error
      ? inner.message
          .replace(/^D1_ERROR:\s*/, '')
          .replace(/:?\s*SQLITE_\w+$/, '')
          .trim()
      : '';

  return reason
    ? `The query could not run: ${reason}.`
    : 'The query could not run.';
}

const makeQueries = Effect.gen(function* () {
  const { db, query: run } = yield* Database;
  const collectionsService = yield* Collections;

  function rowsOf(statementSql: SQL) {
    return run(() => db.all<Row>(statementSql)).pipe(
      Effect.timeoutOption(previewTime),
    );
  }

  /**
   * Runs a query on the selected environment and returns its first rows, with
   * the rows each step of a visual query leaves. Only owners and designers
   * may, as only they read development data.
   */
  const previewQuery = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: QueryPreviewInput,
  ) {
    const { collections, authorized } =
      yield* collectionsService.queryableCollections(projectId, partId);
    const schema: QueryCollection[] = collections.map((collection) => ({
      id: collection.id,
      name: collection.name,
      slug: collection.slug,
      fields: collection.fields,
    }));
    const parsed = parseQuery(input.query, schema);

    if (!parsed.query) {
      return {
        status: 'invalid',
        problem: parsed.problem,
      } satisfies QueryPreview;
    }

    const items = previewItems(
      projectId,
      partId,
      input.environment ?? 'development',
      authorized,
    );
    const compiled = compileQuery(parsed.query, schema, {
      maximumRows: maximumPreviewRows + 1,
    });
    const types = new Map(
      compiled.description.parameters.map((parameter) => [
        parameter.name,
        parameter.type,
      ]),
    );

    function valuesOf(names: string[]) {
      return names.map((name) =>
        parameterValue(input.parameters[name], types.get(name) ?? 'text'),
      );
    }

    /**
     * The rows a step leaves: `null` when it cannot be counted, and none
     * when counting it ran out of time.
     */
    function count(text: string) {
      const step = parseQuery(text, schema);

      if (!step.query) {
        return Effect.succeed(Option.some<number | null>(null));
      }

      const stepCompiled = compileQuery(step.query, schema);
      const stepTypes = new Map(
        stepCompiled.description.parameters.map((parameter) => [
          parameter.name,
          parameter.type,
        ]),
      );
      const values = stepCompiled.parameters.map((name) =>
        parameterValue(input.parameters[name], stepTypes.get(name) ?? 'text'),
      );

      return rowsOf(
        statement(
          stepCompiled,
          items,
          values,
          (body) => sql`SELECT count(*) AS "n" FROM (${body})`,
        ),
      ).pipe(
        Effect.map(Option.map(([row]): number | null => Number(row?.n ?? 0))),
        Effect.catchTag('DatabaseError', () =>
          Effect.succeed(Option.some<number | null>(null)),
        ),
      );
    }

    const result = yield* rowsOf(
      statement(compiled, items, valuesOf(compiled.parameters)),
    ).pipe(
      Effect.map((rows) => ({ rows, error: null })),
      Effect.catchTag('DatabaseError', (error) =>
        Effect.succeed({ rows: Option.none<Row[]>(), error }),
      ),
    );

    if (result.error) {
      return {
        status: 'failed',
        message: failure(result.error.cause),
      } satisfies QueryPreview;
    }

    if (Option.isNone(result.rows)) {
      return {
        status: 'failed',
        message: 'The query took longer than 5 seconds.',
      } satisfies QueryPreview;
    }

    // The deadline only stops waiting: D1 cannot stop a statement it has
    // started. So steps are counted once the query has run, one at a time,
    // and counting stops at the first that runs out of time, leaving at
    // most one statement running on after a preview.
    const counts: (number | null)[] = input.steps.map(() => null);

    for (const [index, text] of input.steps.entries()) {
      const counted = yield* count(text);

      if (Option.isNone(counted)) {
        break;
      }

      counts[index] = counted.value;
    }

    const { columns } = compiled.description;
    const rows = result.rows.value;

    return {
      status: 'ready',
      columns,
      rows: rows
        .slice(0, maximumPreviewRows)
        .map((row) => presentRow(row, columns)),
      truncated: rows.length > maximumPreviewRows,
      counts,
    } satisfies QueryPreview;
  });

  /**
   * What a stored query returns from the project's published live items, or
   * why it cannot run. It checks no permission: callers run only queries
   * that a release holds or is being published with, for the project that
   * release belongs to.
   */
  const publishedRows = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    query: Query,
    schema: readonly QueryCollection[],
    inputs: Readonly<Record<string, string>>,
  ) {
    const compiled = yield* Effect.try({
      try: () =>
        compileQuery(query, schema, { maximumRows: maximumPublishedRows + 1 }),
      catch: () => null,
    }).pipe(Effect.catch(() => Effect.succeed(null)));

    if (!compiled) {
      return {
        status: 'failed',
        message: 'Its query uses a collection or field that is gone.',
      } satisfies PublishedRows;
    }

    const types = new Map(
      compiled.description.parameters.map((parameter) => [
        parameter.name,
        parameter.type,
      ]),
    );
    const result = yield* rowsOf(
      statement(
        compiled,
        publishedItems(projectId, partId),
        compiled.parameters.map((name) =>
          parameterValue(inputs[name], types.get(name) ?? 'text'),
        ),
      ),
    ).pipe(
      Effect.map((rows) => ({ rows, message: '' })),
      Effect.catchTag('DatabaseError', (error) =>
        Effect.succeed({
          rows: Option.none<Row[]>(),
          message: failure(error.cause),
        }),
      ),
    );

    if (Option.isNone(result.rows)) {
      return {
        status: 'failed',
        message: result.message || 'The query took longer than 5 seconds.',
      } satisfies PublishedRows;
    }

    const rows = result.rows.value;

    if (rows.length > maximumPublishedRows) {
      return {
        status: 'failed',
        message: 'The query returns more than 1,000 rows. Limit them.',
      } satisfies PublishedRows;
    }

    const { columns, shape } = compiled.description;

    return {
      status: 'ready',
      columns,
      shape,
      rows: rows.map((row) => presentRow(row, columns)),
    } satisfies PublishedRows;
  });

  /** The published live items of a collection that get their own pages. */
  const publishedAddresses = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    collection: QueryCollection,
  ) {
    const rows = yield* run(() =>
      db.all<{ slug: string; values: string }>(
        sql`WITH "items" AS (${publishedItems(projectId, partId)}) SELECT "slug", "values" FROM "items" WHERE "collection_id" = ${collection.id} ORDER BY "slug" LIMIT ${maximumItemPages + 1}`,
      ),
    );

    return rows.map((row) => ({
      slug: row.slug,
      title: itemTitle([...collection.fields], JSON.parse(row.values)),
    }));
  });

  /**
   * What a stored query returns for each of these item addresses, which the
   * parameters of `addressed` stand for. One statement reads many items, so
   * a collection of any size takes few. Like `publishedRows`, it checks no
   * permission.
   */
  const publishedRowsForItems = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    query: Query,
    schema: readonly QueryCollection[],
    inputs: Readonly<Record<string, string>>,
    addressed: ReadonlySet<string>,
    addresses: readonly string[],
  ) {
    const compiled = yield* Effect.try({
      try: () =>
        compileQuery(query, schema, { maximumRows: maximumPublishedRows + 1 }),
      catch: () => null,
    }).pipe(Effect.catch(() => Effect.succeed(null)));

    if (!compiled) {
      return {
        status: 'failed' as const,
        message: 'Its query uses a collection or field that is gone.',
      };
    }

    const { columns, shape, parameters } = compiled.description;
    const types = new Map(parameters.map((item) => [item.name, item.type]));
    const values = compiled.parameters.map((name) =>
      addressed.has(name)
        ? sql.raw('"address"."value"')
        : parameterValue(inputs[name], types.get(name) ?? 'text'),
    );
    const cells = sql.raw(columns.map((_, index) => `"c${index}"`).join(', '));
    const found = new Map<string, QueryCell[][]>();
    let characters = 0;

    for (let start = 0; start < addresses.length; start += itemsPerStatement) {
      const chunk = JSON.stringify(
        addresses.slice(start, start + itemsPerStatement),
      );
      const result = yield* rowsOf(
        statement(
          compiled,
          publishedItems(projectId, partId),
          values,
          (body) =>
            sql`SELECT "address"."value" AS "slug", (SELECT json_group_array(json_array(${cells})) FROM (${body})) AS "rows" FROM json_each(${chunk}) AS "address"`,
        ),
      ).pipe(
        Effect.map((rows) => ({ rows, message: '' })),
        Effect.catchTag('DatabaseError', (error) =>
          Effect.succeed({
            rows: Option.none<Row[]>(),
            message: failure(error.cause),
          }),
        ),
      );

      if (Option.isNone(result.rows)) {
        return {
          status: 'failed' as const,
          message: result.message || 'The query took longer than 5 seconds.',
        };
      }

      for (const row of result.rows.value) {
        const text = String(row.rows);
        characters += text.length;

        // Every item's rows are held at once until the pages are written.
        if (characters > maximumItemRowCharacters) {
          return {
            status: 'failed' as const,
            message:
              'Its rows for every item are too much data together. Limit them.',
          };
        }

        const list = JSON.parse(text) as unknown[][];

        if (list.length > maximumPublishedRows) {
          return {
            status: 'failed' as const,
            message: 'The query returns more than 1,000 rows. Limit them.',
          };
        }

        found.set(
          String(row.slug),
          list.map((cellsOfRow) =>
            columns.map((column, index) => {
              const value = cellsOfRow[index] ?? null;

              // SQLite nests a value that is JSON itself, such as a link.
              return presentValue(
                typeof value === 'object' && value !== null
                  ? JSON.stringify(value)
                  : value,
                column.type,
              );
            }),
          ),
        );
      }
    }

    return { status: 'ready' as const, columns, shape, rows: found };
  });

  return {
    previewQuery,
    publishedRows,
    publishedAddresses,
    publishedRowsForItems,
  };
});

export class Queries extends Context.Service<Queries>()(
  '@texivora/backend/Queries',
  { make: makeQueries },
) {
  static layer = Layer.effect(Queries, Queries.make);
}
