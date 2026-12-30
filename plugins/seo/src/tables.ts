import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * How each site shows elsewhere, once someone chose something for it. The
 * migration also ties each one to its app, whose table belongs to the platform.
 */
export const sites = sqliteTable('seo_sites', {
  id: text().primaryKey(),
  applicationId: text('application_id').notNull(),
  appId: text('app_id').notNull().unique('seo_sites_app_idx'),
  title: text().notNull(),
  description: text().notNull(),
  /** The IDs of images in the project's library. */
  icon: text(),
  image: text(),
  isListed: integer('is_listed', { mode: 'boolean' }).notNull(),
});
