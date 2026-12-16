import { type ApplicationPermission, rolesWith } from '@texivora/kernel';
import { sql } from 'drizzle-orm';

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
  projectId: string,
  permission: ApplicationPermission,
) {
  const owner = sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${projectId} AND w.owner_id = ${actorId} AND w.deleted_at IS NULL)`;
  const roles = rolesWith(permission);

  if (roles.length === 0) {
    return owner;
  }

  const allowed = sql.join(
    roles.map((role) => sql`${role}`),
    sql`, `,
  );

  return sql`(${owner} OR EXISTS (SELECT 1 FROM application_grants g JOIN applications a ON a.id = g.application_id JOIN workspaces w ON w.id = a.workspace_id WHERE g.application_id = ${projectId} AND g.user_id = ${actorId} AND g.role IN (${allowed}) AND w.deleted_at IS NULL))`;
}
