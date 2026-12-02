import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export function createDatabase(binding: D1Database) {
  const db = drizzle(binding, { schema });

  return { db };
}

export type Database = ReturnType<typeof createDatabase>['db'];
