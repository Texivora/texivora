import type { FontFace } from '@texivora/core-plugin';
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/**
 * The fonts that each project added. A removed one stays, no longer offered,
 * as text can still use it. The migration also ties each one to its project,
 * whose table belongs to the platform.
 */
export const projectFonts = sqliteTable(
  'project_fonts',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    name: text().notNull(),
    fallback: text({ enum: ['sans-serif', 'serif', 'monospace'] }).notNull(),
    /** What its license is called, and what it says. */
    license: text().notNull(),
    licenseText: text('license_text').notNull(),
    catalogId: text('catalog_id'),
    faces: text({ mode: 'json' }).$type<FontFace[]>().notNull(),
    isOffered: integer('is_offered', { mode: 'boolean' }).notNull(),
  },
  (table) => [
    uniqueIndex('project_fonts_name_idx').on(table.applicationId, table.name),
  ],
);
