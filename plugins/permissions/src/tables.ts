import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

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
  },
  (table) => [
    uniqueIndex('roles_workspace_idx').on(table.id, table.workspaceId),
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

/** What a role can or can't do, other than what it starts with. */
export const roleRules = sqliteTable(
  'role_rules',
  {
    roleId: text('role_id').notNull(),
    workspaceId: text('workspace_id').notNull(),
    action: text().notNull(),
    allows: integer({ mode: 'boolean' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roleId, table.action] }),
    foreignKey({
      columns: [table.roleId, table.workspaceId],
      foreignColumns: [roles.id, roles.workspaceId],
    }),
  ],
);
