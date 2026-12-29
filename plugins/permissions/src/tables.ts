import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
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

/**
 * What to leave as it is of an element, and of everything inside it. It is
 * apart from the page, so that no save of the page can lift it. The migration
 * also ties each one to its project and to who set it.
 */
export const locks = sqliteTable(
  'locks',
  {
    /** Another one whenever the lock changes. */
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    /** The page, or the component, that the element is in. */
    resourceId: text('resource_id').notNull(),
    elementId: text('element_id').notNull(),
    groups: text('property_groups', { mode: 'json' })
      .$type<string[]>()
      .notNull(),
    setBy: text('set_by').notNull(),
  },
  (table) => [
    uniqueIndex('locks_element_idx').on(
      table.applicationId,
      table.resourceId,
      table.elementId,
    ),
  ],
);

/**
 * The pages that a role can't see. The migration also ties each one to its
 * page, its project and who set it.
 */
export const hiddenPages = sqliteTable(
  'hidden_pages',
  {
    pageId: text('page_id').notNull(),
    /** A role that every workspace has, or the ID of one of its own. */
    role: text().notNull(),
    applicationId: text('application_id').notNull(),
    setBy: text('set_by').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.role] }),
    index('hidden_pages_application_idx').on(table.applicationId),
  ],
);
