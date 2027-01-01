import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  sqliteView,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/**
 * When something happened that Activity lists. The database's own default only
 * knows the second, which puts things that follow each other in the wrong order.
 * It is not named here, as Drizzle would then use that one.
 */
function happenedAt() {
  return integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date());
}

export const backgroundJobs = sqliteTable(
  'background_jobs',
  {
    id: text().primaryKey(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    projectId: text('project_id')
      .notNull()
      .references(() => applications.id),
    partId: text('part_id').notNull(),
    collectionId: text('collection_id')
      .notNull()
      .references(() => projectCollections.id),
    collectionRevision: integer('collection_revision').notNull(),
    command: text({ enum: ['active', 'paused', 'stopped'] })
      .notNull()
      .default('active'),
    dismissedAt: integer('dismissed_at'),
    controlSynced: integer('control_synced', { mode: 'boolean' })
      .notNull()
      .default(true),
    prompt: text().notNull(),
    total: integer().notNull(),
    completed: integer().notNull().default(0),
    status: text({ enum: ['queued', 'running', 'completed', 'failed'] })
      .notNull()
      .default('queued'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('background_jobs_actor').on(table.actorId, table.createdAt),
    index('background_jobs_pending').on(table.status, table.createdAt),
    check('background_jobs_total', sql`${table.total} BETWEEN 1 AND 100`),
    check(
      'background_jobs_completed',
      sql`${table.completed} BETWEEN 0 AND ${table.total}`,
    ),
    check(
      'background_jobs_status',
      sql`${table.status} IN ('queued', 'running', 'completed', 'failed')`,
    ),
  ],
);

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
    canvasView: text('canvas_view', { enum: ['page', 'overview', 'split'] })
      .notNull()
      .default('page'),
    linkTarget: text('link_target', { enum: ['current', 'new'] })
      .notNull()
      .default('current'),
    // Whether page and component edits save on their own.
    autosave: integer({ mode: 'boolean' }).notNull().default(true),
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
    // The canvas view pages open in; null uses each person's own default.
    canvasView: text('canvas_view', { enum: ['page', 'overview', 'split'] }),
    // The tab its links open in; null uses each person's own default.
    linkTarget: text('link_target', { enum: ['current', 'new'] }),
    // How much agents may do by themselves; null uses each person's own choice.
    agentAccess: text('agent_access', { enum: ['draft', 'ask', 'direct'] }),
    // Goes up when a plugin that decides what people can do changes something.
    rulesRevision: integer('rules_revision').notNull().default(0),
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

/**
 * Who belongs to a workspace: its owner, and everyone that a project in it was
 * shared with. Triggers add them. It gives no access by itself.
 */
export const workspaceMembers = sqliteTable(
  'workspace_members',
  {
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    joinedAt: integer('joined_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('workspace_members_user_idx').on(table.userId),
  ],
);

export const applications = sqliteTable(
  'applications',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    name: text().notNull(),
    projectType: text('project_type', {
      enum: ['application', 'static-site', 'cms', 'api'],
    })
      .notNull()
      .default('application'),
    configurationRevision: integer('configuration_revision')
      .notNull()
      .default(1),
    description: text().notNull().default(''),
    externalUrl: text('external_url').notNull().default(''),
    iconSource: text('icon_source', { enum: ['favicon', 'upload', 'monogram'] })
      .notNull()
      .default('favicon'),
    iconKey: text('icon_key'),
    faviconKey: text('favicon_key'),
    faviconUrl: text('favicon_url'),
    monogramColor: text('monogram_color'),
    // The canvas view pages open in; null uses the workspace's default.
    canvasView: text('canvas_view', { enum: ['page', 'overview', 'split'] }),
    // The tab its links open in; null uses the workspace's default.
    linkTarget: text('link_target', { enum: ['current', 'new'] }),
    // How much agents may do by themselves; null uses the workspace's choice.
    agentAccess: text('agent_access', { enum: ['draft', 'ask', 'direct'] }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('applications_workspace_idx').on(table.workspaceId),
    unique('applications_scope_unique').on(table.id, table.workspaceId),
    check(
      'project_type_valid',
      sql`${table.projectType} IN ('application', 'static-site', 'cms', 'api')`,
    ),
    check(
      'project_configuration_revision_positive',
      sql`${table.configurationRevision} > 0`,
    ),
  ],
);

/**
 * Something a project contains: an app with its own pages, or its backend or
 * content. A project's default Web app has the project's ID, as its Home page
 * does.
 */
export const projectParts = sqliteTable(
  'project_parts',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    kind: text({
      enum: ['web', 'mobile', 'extension', 'backend', 'content'],
    }).notNull(),
    name: text().notNull(),
    // App settings as JSON: base size class, navigation and entry page.
    settings: text().notNull().default('{}'),
    revision: integer().notNull().default(1),
    // Archived parts keep their data; their pages and targets are closed.
    archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    unique('project_parts_scope_unique').on(table.id, table.applicationId),
    index('project_parts_application_idx').on(table.applicationId),
    check(
      'project_part_kind_valid',
      sql`${table.kind} IN ('web', 'mobile', 'extension', 'backend', 'content')`,
    ),
    check('project_part_settings_json', sql`json_valid(${table.settings})`),
    check('project_part_revision_positive', sql`${table.revision} > 0`),
  ],
);

/**
 * A platform an app part ships to. A `site` target holds the published
 * site's address and live release. A default Web app's site target has the
 * project's ID.
 */
export const partTargets = sqliteTable(
  'part_targets',
  {
    id: text().primaryKey(),
    partId: text('part_id').notNull(),
    applicationId: text('application_id').notNull(),
    platform: text({
      enum: ['site', 'pwa', 'ios', 'android', 'chrome', 'firefox'],
    }).notNull(),
    settings: text().notNull().default('{}'),
    revision: integer().notNull().default(1),
    // The public subdomain of a published site.
    siteSlug: text('site_slug'),
    liveReleaseId: text('live_release_id'),
    // Whether each page save publishes the site again while it is live.
    autoPublish: integer('auto_publish', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    foreignKey({
      columns: [table.partId, table.applicationId],
      foreignColumns: [projectParts.id, projectParts.applicationId],
    }),
    uniqueIndex('part_targets_platform_unique').on(
      table.partId,
      table.platform,
    ),
    uniqueIndex('part_targets_site_slug_unique')
      .on(table.siteSlug)
      .where(sql`${table.siteSlug} IS NOT NULL`),
    check(
      'part_target_platform_valid',
      sql`${table.platform} IN ('site', 'pwa', 'ios', 'android', 'chrome', 'firefox')`,
    ),
    check('part_target_settings_json', sql`json_valid(${table.settings})`),
    check('part_target_revision_positive', sql`${table.revision} > 0`),
  ],
);

/**
 * A domain someone wants their site on. Anyone can claim one, which reserves
 * nothing; it belongs to the site that proved it with its own code.
 */
export const siteDomains = sqliteTable(
  'site_domains',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    targetId: text('target_id')
      .notNull()
      .references(() => partTargets.id),
    domain: text().notNull(),
    // What the domain's DNS has to hold, for this claim only.
    code: text().notNull(),
    status: text({ enum: ['unproven', 'connecting', 'live', 'failing'] })
      .notNull()
      .default('unproven'),
    /** What the last look for the code found, until it was proven. */
    proof: text({ enum: ['found', 'missing', 'unknown', 'held'] }),
    /** Where its DNS is managed, when that is a provider we know. */
    provider: text(),
    checkedAt: integer('checked_at', { mode: 'timestamp_ms' }),
    // Set while it is proven, and cleared by a trigger when it is let go.
    hostnameId: text('hostname_id'),
    provenAt: integer('proven_at', { mode: 'timestamp_ms' }),
    missingSince: integer('missing_since', { mode: 'timestamp_ms' }),
    nextCheckAt: integer('next_check_at', { mode: 'timestamp_ms' }),
    /** Until when a scheduled run has it to itself. */
    busyUntil: integer('busy_until', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    uniqueIndex('site_domains_target_unique').on(table.targetId, table.domain),
    uniqueIndex('site_domains_proven_unique')
      .on(table.domain)
      .where(sql`${table.status} <> 'unproven'`),
    index('site_domains_application_idx').on(table.applicationId),
    index('site_domains_due_idx').on(table.nextCheckAt),
    check(
      'site_domain_status_valid',
      sql`${table.status} IN ('unproven', 'connecting', 'live', 'failing')`,
    ),
  ],
);

/**
 * Domains to remove from Cloudflare. Triggers add one whenever a site lets go
 * of a domain it proved, and nobody connects it again until it is removed.
 */
export const retiredHostnames = sqliteTable('retired_hostnames', {
  domain: text().primaryKey(),
  dueAt: integer('due_at', { mode: 'timestamp_ms' }).notNull().default(sql`0`),
});

/**
 * Subdomains that sites had before. Nobody else can take one, so that old links
 * still lead to the site and never to somebody else's.
 */
export const formerSiteSlugs = sqliteTable(
  'former_site_slugs',
  {
    slug: text().primaryKey(),
    targetId: text('target_id')
      .notNull()
      .references(() => partTargets.id),
    leftAt: integer('left_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('former_site_slugs_target_idx').on(table.targetId, table.leftAt),
  ],
);

/**
 * Where a site sends visits to addresses it has no page at. They apply to
 * its live release, and to every later one, as soon as they are saved.
 */
export const siteRedirects = sqliteTable(
  'site_redirects',
  {
    targetId: text('target_id')
      .notNull()
      .references(() => partTargets.id),
    /** A path as `redirectSource` writes it, with a slash before it. */
    source: text().notNull(),
    target: text().notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [primaryKey({ columns: [table.targetId, table.source] })],
);

export const projectPages = sqliteTable(
  'project_pages',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    // The app part the page belongs to. Required and kept in the page's
    // project by triggers, because SQLite cannot add a required column.
    partId: text('part_id').references(() => projectParts.id),
    name: text().notNull(),
    revision: integer().notNull().default(1),
    // Pinned at first publish, so renaming a page keeps its public URL.
    slug: text(),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    unique('project_pages_scope_unique').on(table.id, table.applicationId),
    uniqueIndex('project_pages_slug_unique')
      .on(table.partId, table.slug)
      .where(sql`${table.slug} IS NOT NULL AND ${table.deletedAt} IS NULL`),
    index('project_pages_application_idx').on(
      table.applicationId,
      table.createdAt,
    ),
    check('project_page_revision_positive', sql`${table.revision} > 0`),
  ],
);

export const pageRevisions = sqliteTable(
  'page_revisions',
  {
    pageId: text('page_id').notNull(),
    applicationId: text('application_id').notNull(),
    revision: integer().notNull(),
    name: text().notNull(),
    document: text().notNull(),
    // Who saved it; empty for revisions from before this was recorded.
    actorId: text('actor_id').references(() => user.id),
    // When the run of autosaves this revision belongs to began. Only these
    // revisions can be deleted, when the run's next autosave replaces them.
    autosaveStartedAt: integer('autosave_started_at', { mode: 'timestamp_ms' }),
    createdAt: happenedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.pageId, table.revision] }),
    index('page_revisions_application_idx').on(
      table.applicationId,
      table.createdAt,
    ),
    foreignKey({
      columns: [table.pageId, table.applicationId],
      foreignColumns: [projectPages.id, projectPages.applicationId],
    }),
    check('page_revision_positive', sql`${table.revision} > 0`),
    check('page_document_json', sql`json_valid(${table.document})`),
  ],
);

/** A project's theme: which saved revision is current. */
export const projectThemes = sqliteTable(
  'project_themes',
  {
    applicationId: text('application_id')
      .primaryKey()
      .references(() => applications.id),
    revision: integer().notNull().default(1),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    check('project_theme_revision_positive', sql`${table.revision} > 0`),
  ],
);

/** Every saved theme document. Revisions are never changed after saving. */
export const themeRevisions = sqliteTable(
  'theme_revisions',
  {
    applicationId: text('application_id')
      .notNull()
      .references(() => projectThemes.applicationId),
    revision: integer().notNull(),
    document: text().notNull(),
    // Null for the starter theme, which no one saved.
    actorId: text('actor_id').references(() => user.id),
    createdAt: happenedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.applicationId, table.revision] }),
    check('theme_revision_positive', sql`${table.revision} > 0`),
    check('theme_document_json', sql`json_valid(${table.document})`),
  ],
);

/**
 * The current revision of a project's variables document. A project
 * without a row has no variables yet; its first save adds the row.
 */
export const projectVariables = sqliteTable(
  'project_variables',
  {
    applicationId: text('application_id')
      .primaryKey()
      .references(() => applications.id),
    revision: integer().notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    check('project_variables_revision_positive', sql`${table.revision} > 0`),
  ],
);

/**
 * Every saved variables document. Revisions are never changed after
 * saving, so a release can name the one it was published with.
 */
export const variableRevisions = sqliteTable(
  'variable_revisions',
  {
    applicationId: text('application_id')
      .notNull()
      .references(() => projectVariables.applicationId),
    revision: integer().notNull(),
    document: text().notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    createdAt: happenedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.applicationId, table.revision] }),
    check('variable_revision_positive', sql`${table.revision} > 0`),
    check('variable_document_json', sql`json_valid(${table.document})`),
  ],
);

/**
 * The current revision of a project's components document. A project
 * without a row has no components yet; its first save adds the row.
 */
export const projectComponents = sqliteTable(
  'project_components',
  {
    applicationId: text('application_id')
      .primaryKey()
      .references(() => applications.id),
    revision: integer().notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    check('project_components_revision_positive', sql`${table.revision} > 0`),
  ],
);

/**
 * Saved components documents. Revisions are never changed after saving; an
 * autosaved one is replaced by the next autosave of its run.
 */
export const componentRevisions = sqliteTable(
  'component_revisions',
  {
    applicationId: text('application_id')
      .notNull()
      .references(() => projectComponents.applicationId),
    revision: integer().notNull(),
    document: text().notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    // When the run of autosaves this revision belongs to began.
    autosaveStartedAt: integer('autosave_started_at', { mode: 'timestamp_ms' }),
    createdAt: happenedAt(),
  },
  (table) => [
    primaryKey({ columns: [table.applicationId, table.revision] }),
    check('component_revision_positive', sql`${table.revision} > 0`),
    check('component_document_json', sql`json_valid(${table.document})`),
  ],
);

/** An immutable published snapshot of an app's pages for one target. */
/**
 * An image in a project's asset library. The bytes live in private storage
 * under `key`; deleting an asset keeps the row for audit.
 */
export const projectAssets = sqliteTable(
  'project_assets',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    key: text().notNull(),
    name: text().notNull(),
    contentType: text('content_type').notNull(),
    size: integer().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    /**
     * The hash of one that was downloaded for a plugin's answer. The library
     * doesn't list those.
     */
    digest: text(),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('project_assets_application_idx').on(
      table.applicationId,
      table.createdAt,
    ),
    index('project_assets_digest_idx')
      .on(table.applicationId, table.digest)
      .where(sql`${table.digest} IS NOT NULL`),
    check('project_asset_size_positive', sql`${table.size} > 0`),
    check(
      'project_asset_dimensions_positive',
      sql`${table.width} > 0 AND ${table.height} > 0`,
    ),
  ],
);

/**
 * What plugins found out for values on pages, such as what a link says about
 * itself. Kept, so that sites don't wait for it and stay the same.
 */
export const sourceAnswers = sqliteTable(
  'source_answers',
  {
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    source: text().notNull(),
    question: text().notNull(),
    // Nothing if it was asked and nobody could say.
    answer: text(),
    askedAt: integer('asked_at', { mode: 'timestamp_ms' }).notNull(),
    usedAt: integer('used_at', { mode: 'timestamp_ms' }).notNull(),
    claim: text(),
  },
  (table) => [
    primaryKey({
      columns: [table.applicationId, table.source, table.question],
    }),
    index('source_answers_asked_idx').on(table.applicationId, table.askedAt),
    check('source_answers_source', sql`json_valid(${table.source})`),
    check(
      'source_answers_answer',
      sql`${table.answer} IS NULL OR json_valid(${table.answer})`,
    ),
  ],
);

/**
 * A collection of a project's Backend part, such as Posts. Its fields are
 * JSON the kernel's `collectionFields` validates.
 */
export const projectCollections = sqliteTable(
  'project_collections',
  {
    id: text().primaryKey(),
    applicationId: text('application_id').notNull(),
    partId: text('part_id').notNull(),
    name: text().notNull(),
    slug: text().notNull(),
    fields: text().notNull().default('[]'),
    // Removed fields, whose values items keep until they are erased.
    retiredFields: text('retired_fields').notNull().default('[]'),
    revision: integer().notNull().default(1),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    foreignKey({
      columns: [table.partId, table.applicationId],
      foreignColumns: [projectParts.id, projectParts.applicationId],
    }),
    unique('project_collections_scope_unique').on(
      table.id,
      table.applicationId,
    ),
    uniqueIndex('project_collections_slug_unique')
      .on(table.applicationId, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),
    check('project_collection_fields_json', sql`json_valid(${table.fields})`),
    check(
      'project_collection_retired_fields_json',
      sql`json_valid(${table.retiredFields})`,
    ),
    check('project_collection_revision_positive', sql`${table.revision} > 0`),
  ],
);

/**
 * One item of a collection, in its development data or its live data. Its
 * draft and published values are JSON objects keyed by field ID; only
 * published live values ever reach a site. A development copy of a live item
 * keeps its ID, so references between items hold in both.
 */
export const collectionItems = sqliteTable(
  'collection_items',
  {
    id: text().notNull(),
    collectionId: text('collection_id').notNull(),
    applicationId: text('application_id').notNull(),
    // Existing items are live data, the real content.
    environment: text({ enum: ['development', 'live'] })
      .notNull()
      .default('live'),
    slug: text().notNull(),
    position: integer().notNull(),
    draft: text().notNull().default('{}'),
    published: text(),
    // The revision whose draft was published.
    publishedRevision: integer('published_revision'),
    // When the item was last published; empty while it is not.
    publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
    revision: integer().notNull().default(1),
    deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    primaryKey({ columns: [table.id, table.environment] }),
    foreignKey({
      columns: [table.collectionId, table.applicationId],
      foreignColumns: [projectCollections.id, projectCollections.applicationId],
    }),
    // Development and live items each have their own addresses and order.
    uniqueIndex('collection_items_slug_unique')
      .on(table.collectionId, table.environment, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),
    index('collection_items_position_idx').on(
      table.collectionId,
      table.environment,
      table.position,
    ),
    check(
      'collection_item_environment',
      sql`${table.environment} IN ('development', 'live')`,
    ),
    check('collection_item_draft_json', sql`json_valid(${table.draft})`),
    check('collection_item_draft_size', sql`length(${table.draft}) <= 65536`),
    check(
      'collection_item_published_json',
      sql`${table.published} IS NULL OR (json_valid(${table.published}) AND length(${table.published}) <= 65536)`,
    ),
    check(
      'collection_item_published_revision',
      sql`(${table.published} IS NULL) = (${table.publishedRevision} IS NULL)`,
    ),
    check('collection_item_revision_positive', sql`${table.revision} > 0`),
  ],
);

export const projectReleases = sqliteTable(
  'project_releases',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    // Required and kept in the release's project by triggers.
    targetId: text('target_id').references(() => partTargets.id),
    // Counts per target.
    number: integer().notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    rendererVersion: integer('renderer_version').notNull(),
    // The page document version the release was rendered from.
    documentVersion: integer('document_version').notNull().default(3),
    // JSON list of { pageId, revision, slug } the release was built from.
    pages: text().notNull(),
    // The theme revision the release was rendered with; null before themes.
    themeRevision: integer('theme_revision'),
    // The components revision its copies were drawn from; null before this
    // was recorded, and 0 for a project without components.
    componentRevision: integer('component_revision'),
    // JSON list of the collections whose live items the release shows, which
    // is rendered again when they change. Null when it shows none.
    collections: text(),
    // JSON object of the variables its pages use, each with a hash of its
    // definition, to tell when one was changed since. Null when it uses none.
    variables: text(),
    // What plugins put in the head of the site, as JSON, to tell when they
    // would say something else. Null in releases from before they did.
    head: text(),
    // The files of each font its pages use, as JSON, to tell when a plugin has
    // others now. Null in releases from before fonts came from plugins.
    fonts: text(),
    size: integer().notNull(),
    createdAt: happenedAt(),
  },
  (table) => [
    uniqueIndex('project_releases_number_unique').on(
      table.targetId,
      table.number,
    ),
    check('project_release_number_positive', sql`${table.number} > 0`),
    check('project_release_pages_json', sql`json_valid(${table.pages})`),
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
    // `client` grants come from before roles and read as viewers. They stay
    // until every Studio that writes them is gone, then a migration converts
    // them and drops `client`.
    role: text({ enum: ['client', 'designer', 'editor', 'viewer'] }).notNull(),
    /** A role besides those, which then counts. `role` is `viewer` with one. */
    roleId: text('role_id'),
  },
  (table) => [
    primaryKey({ columns: [table.applicationId, table.userId] }),
    index('application_grants_user_idx').on(table.userId),
    check(
      'application_grants_role',
      sql`${table.role} IN ('client', 'designer', 'editor', 'viewer')`,
    ),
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
    /** The role the grant gets when the invitation is accepted. */
    role: text({ enum: ['designer', 'editor', 'viewer'] })
      .notNull()
      .default('viewer'),
    roleId: text('role_id'),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    acceptedAt: integer('accepted_at', { mode: 'timestamp_ms' }),
    revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('invitations_application_idx').on(table.applicationId),
    check(
      'invitations_role',
      sql`${table.role} IN ('designer', 'editor', 'viewer')`,
    ),
  ],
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
    createdAt: happenedAt(),
    /** The agent that did it for the actor, when one did. */
    agentId: text('agent_id'),
    /** The person it was done to, such as a member who was removed. */
    memberId: text('member_id'),
    /** What it was done to, such as a page that was deleted. */
    resourceId: text('resource_id'),
  },
  (table) => [
    index('audit_workspace_idx').on(table.workspaceId, table.createdAt),
    index('audit_application_idx').on(table.applicationId, table.createdAt),
    foreignKey({
      name: 'audit_application_scope_fk',
      columns: [table.applicationId, table.workspaceId],
      foreignColumns: [applications.id, applications.workspaceId],
    }),
  ],
);

/**
 * What Texivora changed by itself, such as in a scheduled run. Changes someone
 * asked for are audit events, which always name that person.
 */
export const systemEvents = sqliteTable(
  'system_events',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    applicationId: text('application_id').references(() => applications.id),
    operation: text().notNull(),
    reason: text().notNull(),
    executionId: text('execution_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('system_events_workspace_idx').on(table.workspaceId, table.createdAt),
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
export const pluginInstallations = sqliteTable(
  'plugin_installations',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    pluginId: text('plugin_id').notNull(),
    releaseVersion: text('release_version').notNull(),
    artifactDigest: text('artifact_digest').notNull(),
    enabled: integer({ mode: 'boolean' }).notNull().default(true),
    allowRead: integer('allow_read', { mode: 'boolean' })
      .notNull()
      .default(false),
    allowWrite: integer('allow_write', { mode: 'boolean' })
      .notNull()
      .default(false),
    revision: integer().notNull().default(1),
  },
  (table) => [
    unique().on(table.applicationId, table.id),
    check('installation_enabled_boolean', sql`${table.enabled} IN (0, 1)`),
    check('installation_read_boolean', sql`${table.allowRead} IN (0, 1)`),
    check('installation_write_boolean', sql`${table.allowWrite} IN (0, 1)`),
    check('installation_revision_positive', sql`${table.revision} > 0`),
  ],
);

/** A plugin that is installed once for every project of a workspace. */
export const workspaceInstallations = sqliteTable(
  'workspace_installations',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id')
      .notNull()
      .references(() => workspaces.id),
    pluginId: text('plugin_id').notNull(),
    releaseVersion: text('release_version').notNull(),
    artifactDigest: text('artifact_digest').notNull(),
    /** Whether it decided what people can do when it was installed. */
    decides: integer({ mode: 'boolean' }).notNull().default(false),
  },
  (table) => [
    uniqueIndex('workspace_installations_plugin_idx').on(
      table.workspaceId,
      table.pluginId,
    ),
  ],
);

/**
 * The plugins each project has, whether it installed them itself or its
 * workspace did for every project. The workspace's goes before its own.
 */
export const projectPlugins = sqliteView('project_plugins', {
  id: text().notNull(),
  applicationId: text('application_id').notNull(),
  pluginId: text('plugin_id').notNull(),
  releaseVersion: text('release_version').notNull(),
  artifactDigest: text('artifact_digest').notNull(),
  forWorkspace: integer('for_workspace', { mode: 'boolean' }).notNull(),
}).existing();

/**
 * A plugin that a workspace has, for all of its projects. One without a
 * workspace came with Texivora before workspaces added their own, and is only
 * there for the projects that still have it installed.
 */
export const workspacePlugins = sqliteTable(
  'workspace_plugins',
  {
    id: text().primaryKey(),
    workspaceId: text('workspace_id').references(() => workspaces.id),
    actorId: text('actor_id').references(() => user.id),
    /** Where it was copied from, such as `iconify:ph`, so it is added once. */
    origin: text(),
    version: text().notNull(),
    /** The IDs of the projects that can use it, or null for all of them. */
    projects: text(),
    /** What the plugin says about itself, as the plugin SDK defines it. */
    definition: text().notNull(),
    /** The drawings of the icons its page shows, by name. */
    drawings: text().notNull(),
    /** Names its files in storage, which never change once it is ready. */
    digest: text().notNull(),
    /** How many icons it has. */
    icons: integer().notNull(),
    /** The plugin that gets these icons once they are all stored. */
    replaces: text(),
    /** Its files are still being stored until it is ready. */
    status: text({ enum: ['adding', 'ready'] })
      .notNull()
      .default('adding'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    uniqueIndex('workspace_plugins_origin_unique').on(
      table.workspaceId,
      table.origin,
    ),
    check(
      'workspace_plugins_status',
      sql`${table.status} IN ('adding', 'ready')`,
    ),
    check(
      'workspace_plugins_definition_json',
      sql`json_valid(${table.definition})`,
    ),
    check(
      'workspace_plugins_drawings_json',
      sql`json_valid(${table.drawings})`,
    ),
    check(
      'workspace_plugins_projects_json',
      sql`json_valid(${table.projects})`,
    ),
  ],
);

export const backgroundJobItems = sqliteTable(
  'background_job_items',
  {
    jobId: text('job_id')
      .notNull()
      .references(() => backgroundJobs.id),
    position: integer().notNull(),
    status: text({ enum: ['running', 'completed', 'failed'] }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.jobId, table.position] })],
);

export const providerBudgets = sqliteTable('provider_budgets', {
  id: text().primaryKey(),
  observedAt: integer('observed_at').notNull().default(0),
  checkedAt: integer('checked_at').notNull().default(0),
  day: integer().notNull().default(0),
  remaining: integer().notNull().default(0),
  rpm: integer().notNull().default(20),
  blockedUntil: integer('blocked_until').notNull().default(0),
  refreshLease: integer('refresh_lease').notNull().default(0),
});
export const providerReservations = sqliteTable(
  'provider_reservations',
  {
    id: text().primaryKey(),
    budgetId: text('budget_id')
      .notNull()
      .references(() => providerBudgets.id),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [
    index('provider_reservations_time').on(table.budgetId, table.createdAt),
  ],
);

// Agent sign-in. Better Auth reads and writes these by its own field names.

/** The keys that sign agents’ access tokens. Private keys are encrypted. */
export const jwks = sqliteTable('jwks', {
  id: text().primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
  alg: text(),
  crv: text(),
});

/** The agents Better Auth has read an identity document for. */
export const oauthClient = sqliteTable(
  'oauth_client',
  {
    id: text().primaryKey(),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: integer({ mode: 'boolean' }),
    skipConsent: integer('skip_consent', { mode: 'boolean' }),
    enableEndSession: integer('enable_end_session', { mode: 'boolean' }),
    subjectType: text('subject_type'),
    scopes: text({ mode: 'json' }),
    clientCredentialsScopes: text('client_credentials_scopes', {
      mode: 'json',
    }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
    name: text(),
    uri: text(),
    icon: text(),
    contacts: text({ mode: 'json' }),
    tos: text(),
    policy: text(),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris', { mode: 'json' }).notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris', { mode: 'json' }),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: integer(
      'backchannel_logout_session_required',
      { mode: 'boolean' },
    ),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text(),
    jwksUri: text('jwks_uri'),
    grantTypes: text('grant_types', { mode: 'json' }),
    responseTypes: text('response_types', { mode: 'json' }),
    requirePKCE: integer('require_p_k_c_e', { mode: 'boolean' }),
    dpopBoundAccessTokens: integer('dpop_bound_access_tokens', {
      mode: 'boolean',
    }),
    referenceId: text('reference_id'),
    metadata: text({ mode: 'json' }),
  },
  (table) => [index('oauth_client_user_id_idx').on(table.userId)],
);

/** What an agent can ask access to: the MCP server. */
export const oauthResource = sqliteTable('oauth_resource', {
  id: text().primaryKey(),
  identifier: text().notNull().unique(),
  name: text().notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes', { mode: 'json' }),
  customClaims: text('custom_claims', { mode: 'json' }),
  dpopBoundAccessTokensRequired: integer('dpop_bound_access_tokens_required', {
    mode: 'boolean',
  }),
  disabled: integer({ mode: 'boolean' }),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }),
  policyVersion: integer('policy_version'),
  metadata: text({ mode: 'json' }),
});

/** Which agents may ask access to which resource. */
export const oauthClientResource = sqliteTable(
  'oauth_client_resource',
  {
    id: text().primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: 'cascade' }),
    metadata: text({ mode: 'json' }),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }),
  },
  (table) => [
    index('oauth_client_resource_resource_id_idx').on(table.resourceId),
    uniqueIndex('oauth_client_resource_pair_idx').on(
      table.clientId,
      table.resourceId,
    ),
  ],
);

/** What an agent renews its access with. Only a hash of each token is kept. */
export const oauthRefreshToken = sqliteTable(
  'oauth_refresh_token',
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text({ mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', {
      mode: 'json',
    }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    revoked: integer({ mode: 'timestamp_ms' }),
    rotatedAt: integer('rotated_at', { mode: 'timestamp_ms' }),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: integer('rotation_replay_expires_at', {
      mode: 'timestamp_ms',
    }),
    authTime: integer('auth_time', { mode: 'timestamp_ms' }),
    confirmation: text({ mode: 'json' }),
    scopes: text({ mode: 'json' }).notNull(),
  },
  (table) => [
    index('oauth_refresh_token_client_id_idx').on(table.clientId),
    index('oauth_refresh_token_session_id_idx').on(table.sessionId),
    index('oauth_refresh_token_user_id_idx').on(table.userId),
    index('oauth_refresh_token_authorization_code_id_idx').on(
      table.authorizationCodeId,
    ),
  ],
);

/** Tokens that are not signed ones. Better Auth needs it; agents get signed ones. */
export const oauthAccessToken = sqliteTable(
  'oauth_access_token',
  {
    id: text().primaryKey(),
    token: text().notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text({ mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', {
      mode: 'json',
    }),
    refreshId: text('refresh_id').references(() => oauthRefreshToken.id, {
      onDelete: 'cascade',
    }),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    revoked: integer({ mode: 'timestamp_ms' }),
    confirmation: text({ mode: 'json' }),
    scopes: text({ mode: 'json' }).notNull(),
  },
  (table) => [
    index('oauth_access_token_client_id_idx').on(table.clientId),
    index('oauth_access_token_session_id_idx').on(table.sessionId),
    index('oauth_access_token_user_id_idx').on(table.userId),
    index('oauth_access_token_authorization_code_id_idx').on(
      table.authorizationCodeId,
    ),
    index('oauth_access_token_refresh_id_idx').on(table.refreshId),
  ],
);

/**
 * Which person lets which agent act for them. Without a row, an agent’s calls
 * are refused.
 */
export const oauthConsent = sqliteTable(
  'oauth_consent',
  {
    id: text().primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: text({ mode: 'json' }),
    requestedUserInfoClaims: text('requested_user_info_claims', {
      mode: 'json',
    }),
    scopes: text({ mode: 'json' }).notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('oauth_consent_client_id_idx').on(table.clientId),
    uniqueIndex('oauth_consent_user_client_idx').on(
      table.userId,
      table.clientId,
    ),
  ],
);

/** Better Auth’s record of used sign-in assertions; approved agents send none. */
export const oauthClientAssertion = sqliteTable('oauth_client_assertion', {
  id: text().primaryKey(),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
});

/** When a person let an agent act for them, and when that ended. Append-only. */
export const agentEvents = sqliteTable(
  'agent_events',
  {
    id: text().primaryKey(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    agentId: text('agent_id').notNull(),
    event: text({ enum: ['connected', 'disconnected'] }).notNull(),
    executionId: text('execution_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('agent_events_actor_idx').on(table.actorId, table.createdAt),
    check(
      'agent_events_event',
      sql`${table.event} in ('connected', 'disconnected')`,
    ),
  ],
);

/**
 * How much a person lets their agents do by themselves. Append-only: the last
 * choice is the one that counts.
 */
export const agentAccessChoices = sqliteTable(
  'agent_access_choices',
  {
    id: text().primaryKey(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id),
    access: text({ enum: ['draft', 'ask', 'direct'] }).notNull(),
    executionId: text('execution_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('agent_access_choices_actor_idx').on(table.actorId, table.createdAt),
    check(
      'agent_access_choices_access',
      sql`${table.access} in ('draft', 'ask', 'direct')`,
    ),
  ],
);

/**
 * Work an agent proposes for one person to look at. It is kept apart from what
 * is saved, so it changes nothing until that person accepts it.
 */
export const drafts = sqliteTable(
  'drafts',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    /** The person it is for, the only one who can open it. */
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id),
    agentId: text('agent_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('drafts_owner_idx').on(
      table.ownerId,
      table.applicationId,
      table.createdAt,
    ),
    index('drafts_expires_idx').on(table.expiresAt),
  ],
);

/**
 * What an agent saved by itself, until the person it works for clears it or a
 * week has passed. It is only for telling them: the audit events are the record.
 */
export const agentSaves = sqliteTable(
  'agent_saves',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id),
    agentId: text('agent_id').notNull(),
    // Not checked by the database, as with the kinds of draft changes.
    kind: text({ enum: ['theme', 'app', 'edits', 'plugin'] }).notNull(),
    /** The app or the plugin, and the project for its theme. */
    resourceId: text('resource_id').notNull(),
    /** What the app or the plugin was called. */
    name: text(),
    /** The names of what changed, as JSON. */
    parts: text().notNull(),
    /** What the person wrote that asked for it, as the agent quotes it. */
    requested: text(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [
    index('agent_saves_owner_idx').on(table.ownerId, table.createdAt),
  ],
);

/**
 * What agents want to do with a tool of a project that waits, until someone
 * accepts it or a week has passed.
 */
export const waitingToolCalls = sqliteTable(
  'waiting_tool_calls',
  {
    id: text().primaryKey(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    /** The person whose agent it is. */
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id),
    agentId: text('agent_id').notNull(),
    toolId: text('tool_id').notNull(),
    title: text().notNull(),
    /** A digest of what the tool did when the agent used it. */
    steps: text().notNull(),
    /** What the agent gave it, as JSON. */
    input: text().notNull(),
    /** The screen of the project where someone accepts it. */
    screen: text().notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('waiting_tool_calls_project_idx').on(
      table.applicationId,
      table.createdAt,
    ),
    index('waiting_tool_calls_owner_idx').on(table.ownerId, table.createdAt),
  ],
);

/** Each document a draft changes, as the draft would save it. */
export const draftChanges = sqliteTable(
  'draft_changes',
  {
    draftId: text('draft_id')
      .notNull()
      .references(() => drafts.id, { onDelete: 'cascade' }),
    // Not checked by the database, which can't take on another kind later
    // without rebuilding the table.
    kind: text({
      enum: [
        'theme',
        'app',
        'edits',
        'page',
        'component',
        'collection',
        'item',
        'variable',
        'image',
        'redirects',
        'name',
        'removal',
        'action',
      ],
    }).notNull(),
    /**
     * What it changes. A project has one theme, so that is the project. An app
     * and everything else that only the draft has get the ID they will be saved
     * with.
     */
    resourceId: text('resource_id').notNull(),
    /**
     * The saved revision it started from. What only the draft has counts its
     * own from 1.
     */
    revision: integer().notNull(),
    document: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.draftId, table.kind, table.resourceId] }),
    check('draft_change_revision_positive', sql`${table.revision} > 0`),
    check('draft_change_document_json', sql`json_valid(${table.document})`),
  ],
);

/**
 * What became of drafts, which are deleted once a person decides on them. A
 * draft that is accepted in parts has a row for each time. Discarded ones are
 * only for the person they were for, and are deleted after a while.
 */
export const closedDrafts = sqliteTable(
  'closed_drafts',
  {
    id: text().primaryKey(),
    /** The draft it was, which can still be there with what was left out. */
    draftId: text('draft_id').notNull(),
    applicationId: text('application_id')
      .notNull()
      .references(() => applications.id),
    /** The person it was for, who decided on it. */
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id),
    agentId: text('agent_id').notNull(),
    // Not checked by the database, as with the kinds of draft changes.
    kind: text({ enum: ['theme', 'app', 'edits'] }).notNull(),
    /** The app, or the project for its theme. */
    resourceId: text('resource_id').notNull(),
    /** What the app was called. */
    name: text(),
    outcome: text({ enum: ['accepted', 'discarded'] }).notNull(),
    /** Whether the agent saved it by itself, where the person allows that. */
    byAgent: integer('by_agent', { mode: 'boolean' }).notNull().default(false),
    executionId: text('execution_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    closedAt: integer('closed_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [
    index('closed_drafts_application_idx').on(
      table.applicationId,
      table.closedAt,
    ),
    index('closed_drafts_outcome_idx').on(table.outcome, table.closedAt),
    check(
      'closed_draft_outcome',
      sql`${table.outcome} IN ('accepted', 'discarded')`,
    ),
  ],
);

/** What was accepted or discarded, one row for each document. */
export const closedDraftChanges = sqliteTable(
  'closed_draft_changes',
  {
    closedId: text('closed_id')
      .notNull()
      .references(() => closedDrafts.id, { onDelete: 'cascade' }),
    // The kinds of draft changes that say what is changed.
    kind: text().notNull(),
    resourceId: text('resource_id').notNull(),
    name: text(),
    /**
     * The saved revision it became, for what keeps all of its revisions: the
     * page, the theme, or the project's components or variables together.
     */
    revision: integer(),
    /** As the draft had it, without what the revision says already. */
    document: text(),
    /** What was there, for what does not keep its earlier revisions. */
    before: text(),
  },
  (table) => [
    primaryKey({ columns: [table.closedId, table.kind, table.resourceId] }),
    check(
      'closed_draft_change_document_json',
      sql`${table.document} IS NULL OR json_valid(${table.document})`,
    ),
    check(
      'closed_draft_change_before_json',
      sql`${table.before} IS NULL OR json_valid(${table.before})`,
    ),
  ],
);

/**
 * The stored file of each image in a draft. The row outlives the draft without
 * its `draftId`, which says that the file can be deleted.
 */
export const draftFiles = sqliteTable(
  'draft_files',
  {
    /** The image's ID, in the draft and later in the library. */
    id: text().primaryKey(),
    draftId: text('draft_id').references(() => drafts.id, {
      onDelete: 'set null',
    }),
    key: text().notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (table) => [index('draft_files_draft_idx').on(table.draftId)],
);
