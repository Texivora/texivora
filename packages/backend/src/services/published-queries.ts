import { itemTitle } from '@texivora/kernel';
import {
  type ColumnType,
  type CompiledQuery,
  compileQuery,
  type Query,
  type QueryCollection,
  type QueryColumn,
  type QueryDescription,
} from '@texivora/queries';
import { type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer, Option } from 'effect';
import { Database } from './database';
import { type ConvertedItem, parameterChunks } from './field-conversions';

/** The most rows a published page's query returns. */
export const maximumPublishedRows = 1000;
/** The most items of a collection that get pages of their own. */
export const maximumItemPages = 1000;
/** How many items one statement reads a query for. */
const itemsPerStatement = 100;

/** The most data a query returns for all item pages together, as JSON. */
const maximumItemRowCharacters = 10_000_000; /** How long a statement is waited for. */
const statementTime = '5 seconds';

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
export type Row = Record<string, unknown>;

const yes = new Set(['true', '1', 'yes']);
const no = new Set(['false', '0', 'no']);

/**
 * Whose items a query reads: those a project has published. Only to show the
 * draft of an app does `draftId` put its new and changed items in place, and
 * leave out those it deletes.
 */
export type ItemSource = {
  projectId: string;
  backendId: string;
  draftId?: string | undefined;
  /** What the draft's changes to fields make of the items it leaves alone. */
  converted?: readonly ConvertedItem[] | undefined;
};

/**
 * The items of a draft, as they would be published now. One that the project
 * has keeps the time it was made, and one that was deleted since is left out.
 */
function draftedItems(projectId: string, draftId: string) {
  return sql`SELECT change.resource_id, change.document ->> '$.collectionId', change.document ->> '$.slug', coalesce(saved.created_at, draft.created_at + row_number() OVER (ORDER BY change.rowid)), draft.created_at, change.document -> '$.values' FROM draft_changes AS change JOIN drafts AS draft ON draft.id = change.draft_id LEFT JOIN collection_items AS saved ON saved.id = change.resource_id AND saved.environment = 'live' AND saved.deleted_at IS NULL WHERE draft.id = ${draftId} AND draft.application_id = ${projectId} AND change.kind = 'item' AND coalesce(change.document ->> '$.published', 1) AND (change.document ->> '$.base' IS NULL OR saved.id IS NOT NULL)`;
}

/**
 * Published values of this project's live items, and nothing else: no draft,
 * no development item and no item that was deleted or taken back. A draft
 * saved since does not change when an item says it was updated.
 */
function publishedItems({
  projectId,
  backendId,
  draftId,
  converted = [],
}: ItemSource) {
  const drafted = draftId
    ? sql` AND item.id NOT IN (SELECT resource_id FROM draft_changes WHERE draft_id = ${draftId} AND kind IN ('item', 'removal')) UNION ALL SELECT * FROM (${draftedItems(projectId, draftId)})`
    : sql``;
  const patches = parameterChunks([...converted]).map(
    (chunk) =>
      sql`SELECT value ->> '$.i' AS id, value -> '$.p' AS "values" FROM json_each(${JSON.stringify(chunk)})`,
  );
  // Read once and looked up by ID, however many items there are.
  const conversions =
    patches.length > 0
      ? {
          with: sql`WITH patches AS MATERIALIZED (${sql.join(patches, sql` UNION ALL `)}) `,
          values: sql`coalesce(json_patch(item.published, patches."values"), item.published)`,
          join: sql` LEFT JOIN patches ON patches.id = item.id`,
        }
      : { with: sql``, values: sql`item.published`, join: sql`` };

  return sql`${conversions.with}SELECT item.id, item.collection_id, item.slug, item.created_at, coalesce(item.published_at, item.updated_at) AS updated_at, ${conversions.values} AS "values" FROM collection_items AS item${conversions.join} WHERE item.application_id = ${projectId} AND item.environment = 'live' AND item.deleted_at IS NULL AND item.published IS NOT NULL AND EXISTS (SELECT 1 FROM project_collections AS collection WHERE collection.id = item.collection_id AND collection.application_id = ${projectId} AND collection.part_id = ${backendId} AND collection.deleted_at IS NULL)${drafted}`;
}

export function statement(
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
export function parameterValue(value: string | undefined, type: ColumnType) {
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

export function presentRow(row: Row, columns: readonly QueryColumn[]) {
  return columns.map((column, index) =>
    presentValue(row[`c${index}`] ?? null, column.type),
  );
}

// SQLite says why a query failed; D1 wraps it in its own words.
export function failure(cause: unknown) {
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

/** Runs a statement, giving up on it after a while. */
export function rowsWithin(
  { db, query }: Database['Service'],
  statementSql: SQL,
) {
  return query(() => db.all<Row>(statementSql)).pipe(
    Effect.timeoutOption(statementTime),
  );
}

/**
 * Reads what a project's published live items hold, for its sites. It needs
 * no person and checks no permission, so the sites Worker can use it too.
 */
const makePublishedQueries = Effect.gen(function* () {
  const database = yield* Database;
  const { db, query: run } = database;
  const rowsOf = (statementSql: SQL) => rowsWithin(database, statementSql);

  /**
   * What a stored query returns from the project's published live items, or
   * why it cannot run. It checks no permission: callers run only queries
   * that a release holds or is being published with, for the project that
   * release belongs to.
   */
  const publishedRows = Effect.fnUntraced(function* (
    from: ItemSource,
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
        publishedItems(from),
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
    from: ItemSource,
    collection: QueryCollection,
  ) {
    const rows = yield* run(() =>
      db.all<{ slug: string; values: string }>(
        sql`WITH "items" AS (${publishedItems(from)}) SELECT "slug", "values" FROM "items" WHERE "collection_id" = ${collection.id} ORDER BY "slug" LIMIT ${maximumItemPages + 1}`,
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
    from: ItemSource,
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
          publishedItems(from),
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

  /** The images a project's published live items hold in these fields. */
  const publishedImages = Effect.fnUntraced(function* (
    from: ItemSource,
    fieldIds: readonly string[],
  ) {
    if (fieldIds.length === 0) {
      return [];
    }

    const rows = yield* run(() =>
      db.all<{ id: string }>(
        sql`WITH "items" AS (${publishedItems(from)}) SELECT DISTINCT "field"."value" AS "id" FROM "items", json_each("items"."values") AS "field" WHERE "field"."key" IN (SELECT "value" FROM json_each(${JSON.stringify(fieldIds)})) AND "field"."type" = 'text' ORDER BY "id"`,
      ),
    );

    return rows.map(({ id }) => id);
  });

  return {
    publishedRows,
    publishedAddresses,
    publishedRowsForItems,
    publishedImages,
  };
});

export class PublishedQueries extends Context.Service<PublishedQueries>()(
  '@texivora/backend/PublishedQueries',
  { make: makePublishedQueries },
) {
  static layer = Layer.effect(PublishedQueries, PublishedQueries.make);
}
