import type { ItemEnvironment } from '@texivora/kernel';
import {
  type ColumnType,
  type CompiledQuery,
  compileQuery,
  parseQuery,
  type QueryCollection,
  type QueryColumn,
  type QueryProblem,
} from '@texivora/queries';
import { type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer, Option } from 'effect';
import { Collections } from './collections';
import { Database } from './database';

/** The most rows a preview returns. */
export const maximumPreviewRows = 1000;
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

function statement(
  compiled: CompiledQuery,
  items: SQL,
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
        .map((row) =>
          columns.map((column, index) =>
            presentValue(row[`c${index}`] ?? null, column.type),
          ),
        ),
      truncated: rows.length > maximumPreviewRows,
      counts,
    } satisfies QueryPreview;
  });

  return { previewQuery };
});

export class Queries extends Context.Service<Queries>()(
  '@texivora/backend/Queries',
  { make: makeQueries },
) {
  static layer = Layer.effect(Queries, Queries.make);
}
