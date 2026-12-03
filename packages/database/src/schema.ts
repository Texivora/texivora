import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
} from 'drizzle-orm/sqlite-core';

export const user = sqliteTable('users', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' })
    .notNull()
    .default(false),
  image: text(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const userAppearance = sqliteTable(
  'user_appearance',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    iconShape: text('icon_shape', { enum: ['circle', 'rounded', 'square'] })
      .notNull()
      .default('circle'),
  },
  (table) => [
    check(
      'user_appearance_shape',
      sql`${table.iconShape} in ('circle', 'rounded', 'square')`,
    ),
  ],
);

export const userAppearanceEvents = sqliteTable('user_appearance_events', {
  id: text().primaryKey(),
  actorId: text('actor_id')
    .notNull()
    .references(() => user.id),
  executionId: text('execution_id').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const session = sqliteTable(
  'sessions',
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [index('sessions_user_idx').on(table.userId)],
);

export const account = sqliteTable(
  'accounts',
  {
    id: text().primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    scope: text(),
    password: text(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('accounts_user_idx').on(table.userId),
    unique('accounts_provider_unique').on(table.providerId, table.accountId),
  ],
);

export const verification = sqliteTable('verifications', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export const workspaces = sqliteTable(
  'workspaces',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    imageKey: text('image_key'),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [index('workspaces_owner_idx').on(table.ownerId)],
);

export const applications = sqliteTable(
  'applications',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    name: text().notNull(),
    description: text().notNull().default(''),
    externalUrl: text('external_url').notNull().default(''),
    iconSource: text('icon_source', { enum: ['favicon', 'upload', 'monogram'] })
      .notNull()
      .default('favicon'),
    iconKey: text('icon_key'),
    faviconKey: text('favicon_key'),
    faviconUrl: text('favicon_url'),
    monogramColor: text('monogram_color'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('applications_workspace_idx').on(table.workspaceId),
    unique('applications_scope_unique').on(table.id, table.workspaceId),
  ],
);

export const applicationGrants = sqliteTable(
  'application_grants',
  {
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    role: text({ enum: ['client'] }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.applicationId, table.userId] }),
    index('application_grants_user_idx').on(table.userId),
    check('application_grants_client_role', sql`${table.role} = 'client'`),
  ],
);

export const invitations = sqliteTable(
  'invitations',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    email: text().notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    acceptedAt: integer('accepted_at', { mode: 'timestamp_ms' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [index('invitations_application_idx').on(table.applicationId)],
);

export const auditEvents = sqliteTable(
  'audit_events',
  {
    id: text().primaryKey(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    applicationId: text('application_id').references(() => applications.id),
    operation: text().notNull(),
    executionId: text('execution_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('audit_workspace_idx').on(table.workspaceId, table.createdAt),
    foreignKey({
      name: 'audit_application_scope_fk',
      columns: [table.applicationId, table.workspaceId],
      foreignColumns: [applications.id, applications.workspaceId],
    }),
  ],
);

export const authRateLimits = sqliteTable(
  'auth_rate_limits',
  {
    keyHash: text('key_hash').primaryKey(),
    count: integer().notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('auth_rate_limits_expiry_idx').on(table.expiresAt),
    check('auth_rate_limits_count_positive', sql`${table.count} > 0`),
  ],
);

export const mutationChecks = sqliteTable(
  'mutation_checks',
  {
    id: text().primaryKey(),
    allowed: integer().notNull(),
  },
  (table) => [check('mutation_authorized', sql`${table.allowed} = 1`)],
);
