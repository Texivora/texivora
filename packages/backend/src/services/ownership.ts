import { type SQL, sql } from 'drizzle-orm';

/**
 * The role that a stored grant or invitation gives. One that came with
 * Texivora is in `role`, which a Studio from before other roles also reads, and
 * any other in `role_id`. Grants from before roles are `client`, which is a
 * viewer. What a role means is up to the plugins that decide it.
 */
export function storedRole(role: SQL, roleId: SQL) {
  return sql<string>`coalesce(${roleId}, CASE WHEN ${role} = 'client' THEN 'viewer' ELSE ${role} END)`;
}

/** How a role is stored. An older Studio sees another one as a viewer. */
export function roleColumns(role: string) {
  switch (role) {
    case 'designer':
    case 'editor':
    case 'viewer':
      return { role, roleId: null } as const;
    default:
      return { role: 'viewer', roleId: role } as const;
  }
}

export function ownsWorkspace(actorId: string, workspaceId: string) {
  return sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND owner_id = ${actorId} AND deleted_at IS NULL)`;
}

export function ownsProject(actorId: string, projectId: string | SQL) {
  return sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${projectId} AND w.owner_id = ${actorId} AND w.deleted_at IS NULL)`;
}

/**
 * Whether the actor owns the project's workspace or it is shared with them.
 * Used inside a write batch, so someone who was taken out since the operation
 * began still can't write. It says nothing of what they can do there: the
 * checkpoint has to allow that first, in the same request, and `Database` then
 * refuses writes once any rule changes.
 */
export function isInProject(actorId: string, projectId: string | SQL) {
  return sql`(${ownsProject(actorId, projectId)} OR EXISTS (SELECT 1 FROM application_grants g JOIN applications a ON a.id = g.application_id JOIN workspaces w ON w.id = a.workspace_id WHERE g.application_id = ${projectId} AND g.user_id = ${actorId} AND w.deleted_at IS NULL))`;
}
