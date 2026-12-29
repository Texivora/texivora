import {
  grantableAction,
  type ProjectAction,
  type ProjectRole,
  type RequiredActions,
  rolesWith,
} from '@texivora/kernel';
import { type SQL, sql } from 'drizzle-orm';

/**
 * A stored grant's role. Grants from before roles are `client`, which is a
 * viewer; they stay stored as `client` while a Studio that writes them may
 * still be running.
 */
export function grantRole(stored: ProjectRole | 'client'): ProjectRole {
  return stored === 'client' ? 'viewer' : stored;
}

/** A stored grant role column, read as `grantRole` reads it. */
export function grantRoleSql(column: SQL) {
  return sql<ProjectRole>`CASE WHEN ${column} = 'client' THEN 'viewer' ELSE ${column} END`;
}

/** The role that the workspace made, of a grant or an invitation, or null. */
export function ownRoleOf(table: 'application_grants' | 'invitations') {
  return sql<{
    id: string;
    name: string;
  } | null>`(SELECT json_object('id', o.id, 'name', o.name) FROM roles o WHERE o.id = ${sql.raw(table)}.role_id)`
    .mapWith((value: string) => JSON.parse(value))
    .as('own_role');
}

/**
 * Whether no rule hides a page from the actor's role in its project. Nothing is
 * hidden from the workspace's owner. It says nothing about what else they need
 * to open it.
 */
export function seesPage(actorId: string, pageId: string | SQL) {
  return sql<boolean>`NOT EXISTS (SELECT 1 FROM hidden_pages h JOIN application_grants g ON g.application_id = h.application_id AND g.user_id = ${actorId} JOIN applications a ON a.id = h.application_id JOIN workspaces w ON w.id = a.workspace_id WHERE h.page_id = ${pageId} AND w.owner_id <> ${actorId} AND h.role = coalesce(g.role_id, ${grantRoleSql(sql`g.role`)}))`;
}

export function ownsWorkspace(actorId: string, workspaceId: string) {
  return sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND owner_id = ${actorId} AND deleted_at IS NULL)`;
}

/**
 * Names that are fixed in the code, for `IN (…)`. They are written out, since
 * D1 takes 100 values for a query and one can check many things at once.
 */
function listed(names: readonly (ProjectAction | ProjectRole | 'client')[]) {
  return sql.raw(names.map((name) => `'${name}'`).join(', '));
}

/** Whether a role that the workspace made, `r`, can do all of `actions`. */
function ownRoleAllows(actions: readonly ProjectAction[]) {
  // Everyone that a project is shared with can open it.
  const needed = actions.filter((action) => action !== 'project.view');

  if (needed.some((action) => !grantableAction.safeParse(action).success)) {
    return sql`0`;
  }

  if (needed.length === 0) {
    return sql`1`;
  }

  const rules = sql`SELECT count(*) FROM role_rules q WHERE q.role_id = r.id AND q.action IN (${listed(needed)})`;

  return sql`CASE r.starts_with WHEN 'everything' THEN (${rules} AND q.allows = 0) = 0 ELSE (${rules} AND q.allows = 1) = ${sql.raw(String(needed.length))} END`;
}

/**
 * Whether the actor can do `actions` in the project: they own its workspace,
 * or a grant gives them a role that can. Used inside a write batch, so a role
 * changed or revoked since the operation began still stops the write.
 */
export function hasProjectPermission(
  actorId: string,
  projectId: string | SQL,
  actions: RequiredActions,
): SQL {
  if (typeof actions === 'object' && 'anyOf' in actions) {
    const any: SQL[] = actions.anyOf.map((action) =>
      hasProjectPermission(actorId, projectId, action),
    );

    return sql`(${sql.join(any, sql` OR `)})`;
  }

  const required = [...new Set([actions].flat())];
  const owner = sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${projectId} AND w.owner_id = ${actorId} AND w.deleted_at IS NULL)`;
  const allowed: (ProjectRole | 'client')[] = rolesWith(required);

  if (allowed.includes('viewer')) {
    allowed.push('client');
  }

  return sql`(${owner} OR EXISTS (SELECT 1 FROM application_grants g JOIN applications a ON a.id = g.application_id JOIN workspaces w ON w.id = a.workspace_id LEFT JOIN roles r ON r.id = g.role_id AND r.workspace_id = a.workspace_id WHERE g.application_id = ${projectId} AND g.user_id = ${actorId} AND w.deleted_at IS NULL AND CASE WHEN g.role_id IS NULL THEN g.role IN (${listed(allowed)}) WHEN r.id IS NULL THEN 0 ELSE ${ownRoleAllows(required)} END))`;
}
