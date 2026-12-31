import type { ToolStep } from '@texivora/core-plugin';
import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * The tools that each project has for agents. The migration also ties each one
 * to its project, whose table belongs to the platform.
 */
export const projectTools = sqliteTable(
  'project_tools',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    title: text().notNull(),
    description: text().notNull(),
    steps: text({ mode: 'json' }).$type<ToolStep[]>().notNull(),
    waits: integer({ mode: 'boolean' }).notNull(),
    isOn: integer('is_on', { mode: 'boolean' }).notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('project_tools_project_idx').on(table.applicationId, table.createdAt),
  ],
);
