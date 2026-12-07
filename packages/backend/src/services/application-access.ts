import { sql } from 'drizzle-orm';

export function applicationAccess(
  actorId: string,
  applicationId: string,
  permission: 'read' | 'write',
) {
  const client =
    permission === 'read'
      ? sql`OR EXISTS (SELECT 1 FROM application_grants g WHERE g.application_id = a.id AND g.user_id = ${actorId})`
      : sql``;

  return sql`EXISTS (SELECT 1 FROM applications a JOIN workspaces w ON w.id = a.workspace_id WHERE a.id = ${applicationId} AND w.deleted_at IS NULL AND (w.owner_id = ${actorId} ${client}))`;
}
