import { migrate } from 'drizzle-orm/postgres-js/migrator';

import { createDatabase } from './index';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required to run migrations.');
}

const database = createDatabase(connectionString);

try {
  await migrate(database.db, { migrationsFolder: './migrations' });
} finally {
  await database.close();
}
