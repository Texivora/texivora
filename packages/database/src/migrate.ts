import { readFile } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { createDatabase } from './index';

const connectionString = process.env.MIGRATION_DATABASE_URL;

if (!connectionString) {
  throw new Error(
    'MIGRATION_DATABASE_URL is required to run migrations. Runtime DATABASE_URL is not used.',
  );
}

const database = createDatabase(connectionString);

try {
  await migrate(database.db, { migrationsFolder: './migrations' });
  await database.db.execute(
    sql.raw(
      await readFile(
        new URL('../permissions/runtime.sql', import.meta.url),
        'utf8',
      ),
    ),
  );
} finally {
  await database.close();
}
