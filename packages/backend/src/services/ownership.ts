import {
  type ApplicationPermission,
  type ProjectRole,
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

export function ownsWorkspace(actorId: string, workspaceId: string) {
  return sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND owner_id = ${actorId} AND deleted_at IS NULL)`;
}

/**
 * Whether the actor has `permission` in the project: they own its workspace,
 * or a grant gives them a role with it. Used inside a write batch, so a role
 * changed or revoked since the operation began still stops the write.
 */
export function hasProjectPermission(
  actorId: string,
  projectId: string | SQL,
  permission: ApplicationPermission,
) {
  const owner = sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${projectId} AND w.owner_id = ${actorId} AND w.deleted_at IS NULL)`;
  const roles: (ProjectRole | 'client')[] = rolesWith(permission);

  if (roles.includes('viewer')) {
    roles.push('client');
  }

  if (roles.length === 0) {
    return owner;
  }

  const allowed = sql.join(
    roles.map((role) => sql`${role}`),
    sql`, `,
  );

  return sql`(${owner} OR EXISTS (SELECT 1 FROM application_grants g JOIN applications a ON a.id = g.application_id JOIN workspaces w ON w.id = a.workspace_id WHERE g.application_id = ${projectId} AND g.user_id = ${actorId} AND g.role IN (${allowed}) AND w.deleted_at IS NULL))`;
}
