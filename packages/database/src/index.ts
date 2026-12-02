import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export function createDatabase(connectionString: string) {
  const client = postgres(connectionString, { prepare: false, max: 5 });
  const db = drizzle(client, { schema });

  return { db, close: () => client.end() };
}

export type Database = ReturnType<typeof createDatabase>['db'];

export type DatabaseExecutor = Pick<
  Database,
  'select' | 'insert' | 'update' | 'delete' | 'execute' | 'transaction'
>;

export { withActorTransaction } from './actor';
