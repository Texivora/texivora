import type { Database } from '@texivora/database';
import {
  agentEvents,
  oauthAccessToken,
  oauthConsent,
  oauthRefreshToken,
} from '@texivora/database/schema';
import { and, eq, sql } from 'drizzle-orm';

/**
 * Ends what a person let an agent do, or every agent without `agentId`, and
 * records it. Removing the consent alone is not enough: the agent could still
 * renew its access, and use it again once the person connects it anew.
 */
export function disconnectStatements(
  db: Database,
  {
    userId,
    agentId,
    executionId,
  }: { userId: string; agentId?: string; executionId: string },
) {
  const connections = and(
    eq(oauthConsent.userId, userId),
    agentId ? eq(oauthConsent.clientId, agentId) : undefined,
  );

  return [
    db.insert(agentEvents).select(
      db
        .select({
          id: sql<string>`lower(hex(randomblob(16)))`.as('id'),
          actorId: sql<string>`${oauthConsent.userId}`.as('actor_id'),
          agentId: oauthConsent.clientId,
          event: sql<'disconnected'>`'disconnected'`.as('event'),
          executionId: sql<string>`${executionId}`.as('execution_id'),
          createdAt: sql<Date>`(unixepoch() * 1000)`.as('created_at'),
        })
        .from(oauthConsent)
        .where(connections),
    ),
    db
      .delete(oauthAccessToken)
      .where(
        and(
          eq(oauthAccessToken.userId, userId),
          agentId ? eq(oauthAccessToken.clientId, agentId) : undefined,
        ),
      ),
    db
      .delete(oauthRefreshToken)
      .where(
        and(
          eq(oauthRefreshToken.userId, userId),
          agentId ? eq(oauthRefreshToken.clientId, agentId) : undefined,
        ),
      ),
    db.delete(oauthConsent).where(connections),
  ] as const;
}
