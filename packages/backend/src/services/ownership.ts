import { sql } from 'drizzle-orm';

export function ownsWorkspace(actorId: string, workspaceId: string) {
  return sql`EXISTS (SELECT 1 FROM workspaces WHERE id = ${workspaceId} AND owner_id = ${actorId} AND deleted_at IS NULL)`;
}
