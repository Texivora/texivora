import { sql } from 'drizzle-orm';
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/**
 * The files of each project. A removed one stays, so that it can be recovered.
 * The migration also ties each one to its project, whose table belongs to the
 * platform, and lists the public ones for sites in `site_files`.
 */
export const projectFiles = sqliteTable(
  'project_files',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    name: text().notNull(),
    contentType: text('content_type').notNull(),
    /** What is in it now, by the name that the platform keeps it under. */
    content: text().notNull(),
    size: integer().notNull(),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull(),
    changedAt: integer('changed_at').notNull(),
    removedAt: integer('removed_at'),
  },
  (table) => [
    uniqueIndex('project_files_name_idx')
      .on(table.applicationId, sql`${table.name} COLLATE NOCASE`)
      .where(sql`${table.removedAt} IS NULL`),
  ],
);

/** Everything that was ever in each file, the newest one too. */
export const projectFileVersions = sqliteTable(
  'project_file_versions',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    fileId: text('file_id').notNull(),
    content: text().notNull(),
    size: integer().notNull(),
    savedAt: integer('saved_at').notNull(),
  },
  (table) => [
    index('project_file_versions_file_idx').on(
      table.applicationId,
      table.fileId,
      table.savedAt,
    ),
  ],
);
