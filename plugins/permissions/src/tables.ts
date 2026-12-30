import { sql } from 'drizzle-orm';
import { check, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * The roles that workspaces made themselves. The migration also ties each one
 * to its workspace, whose table belongs to the platform.
 */
export const roles = sqliteTable(
  'roles',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    name: text().notNull(),
    startsWith: text('starts_with', {
      enum: ['everything', 'nothing'],
    }).notNull(),
    /** The names of the actions that differ from what it starts with. */
    except: text('except_actions', { mode: 'json' })
      .$type<string[]>()
      .notNull(),
  },
  (table) => [
    uniqueIndex('roles_name_idx').on(
      table.workspaceId,
      sql`${table.name} COLLATE NOCASE`,
    ),
    check(
      'roles_starts_with',
      sql`${table.startsWith} IN ('everything', 'nothing')`,
    ),
  ],
);

/**
 * What people can't do to one thing in a project. It is apart from the thing,
 * so that no save of that can lift it. The migration also ties each one to its
 * project and workspace.
 */
export const rules = sqliteTable(
  'rules',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id').notNull(),
    // Not `applicationId`, as the rules of all projects are read at once.
    projectId: text('project_id').notNull(),
    /** Without one, it is about everyone but the owner. */
    role: text(),
    action: text().notNull(),
    target: text({ mode: 'json' }).$type<string[]>().notNull(),
    parts: text({ mode: 'json' }).$type<string[]>().notNull(),
  },
  (table) => [
    uniqueIndex('rules_target_idx').on(
      table.projectId,
      table.target,
      table.action,
      sql`coalesce(${table.role}, '')`,
    ),
  ],
);
