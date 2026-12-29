import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  // Plugins define their own tables, which would be dropped if left out.
  schema: ['./src/schema.ts', '../../plugins/*/src/tables.ts'],
  out: './d1-migrations',
});
