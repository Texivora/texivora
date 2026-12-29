import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

/**
 * Every note of every project. The migration also ties each one to an
 * installation of its project, whose table belongs to the platform.
 */
export const notes = sqliteTable(
  'notes',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    installationId: text('installation_id').notNull(),
    title: text().notNull(),
    body: text().notNull(),
    revision: integer().notNull().default(1),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('notes_scope_page_idx').on(
      table.applicationId,
      table.installationId,
      table.createdAt,
      table.id,
    ),
    check('notes_revision_positive', sql`${table.revision} > 0`),
    check(
      'notes_title_length',
      sql`length(trim(${table.title})) BETWEEN 1 AND 200`,
    ),
    check('notes_body_length', sql`length(${table.body}) <= 100000`),
    check('notes_created_at_nonnegative', sql`${table.createdAt} >= 0`),
  ],
);
