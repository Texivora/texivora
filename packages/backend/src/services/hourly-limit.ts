import { type SQL, sql } from 'drizzle-orm';

const hour = 60 * 60 * 1000;

/**
 * Whether an operation was recorded fewer than `limit` times in the last hour,
 * in all workspaces of the one's owner. Each use must be recorded with it.
 */
export function underHourlyLimit(
  workspaceId: string,
  operation: string,
  limit: number,
): SQL {
  const workspaces = sql`SELECT w.id FROM workspaces w WHERE w.owner_id = (SELECT owner_id FROM workspaces WHERE id = ${workspaceId})`;

  return sql`(SELECT count(*) FROM audit_events e WHERE e.workspace_id IN (${workspaces}) AND e.created_at > ${Date.now() - hour} AND e.operation = ${operation}) < ${limit}`;
}
