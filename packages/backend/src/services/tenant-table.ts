import type { Database as DatabaseClient } from '@texivora/database';
import {
  and,
  eq,
  exists,
  getTableColumns,
  type InferInsertModel,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

/** The columns that say whose a row is. A table of a plugin has one of them. */
const tenantColumns = ['applicationId', 'workspaceId'] as const;

type TenantColumn = (typeof tenantColumns)[number];

/** Values for some columns of a table, of which one says whose the rows are. */
type Scope<Table extends SQLiteTable> = {
  [Column in TenantColumn & keyof InferInsertModel<Table>]: {
    [Key in Column]: string;
  };
}[TenantColumn & keyof InferInsertModel<Table>] &
  Partial<InferInsertModel<Table>>;

/**
 * A plugin's table, of which only the rows of one tenant can be reached. The
 * database has no such rule of its own, and a plugin must not have to remember
 * it. A new row gets the scope too, whatever its values say.
 */
export function tenantTable<
  Table extends SQLiteTable,
  const Within extends Scope<Table>,
>(db: DatabaseClient, table: Table, scope: Within) {
  type Row = InferInsertModel<Table>;
  type Values = Omit<Row, keyof Within>;
  const columns = getTableColumns(table);
  const within = and(
    ...Object.entries(scope).map(([name, value]) => {
      const column = columns[name];

      // Without a value, the rows of everyone would match.
      if (!column || value === undefined || value === null || value === '') {
        throw new Error(`The scope has no value for ${name}.`);
      }

      return eq(column, value);
    }),
  );

  if (!tenantColumns.some((name) => name in scope)) {
    throw new Error('The scope does not say whose the rows are.');
  }

  return {
    select: (where?: SQL) => db.select().from(table).where(and(within, where)),
    /** Whether it has such a row, to check inside a write. */
    has: (where: SQL) =>
      exists(
        db.select({ found: sql`1` }).from(table).where(and(within, where)),
      ),
    insert: (values: Values) =>
      db.insert(table).values({ ...values, ...scope } as never),
    update: (
      values: { [Key in keyof Values]?: Values[Key] | SQL },
      where: SQL,
    ) =>
      db
        .update(table)
        .set({ ...values, ...scope } as never)
        .where(and(within, where)),
    delete: (where: SQL) => db.delete(table).where(and(within, where)),
  };
}
