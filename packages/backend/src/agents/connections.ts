import type { Database } from '@texivora/database';
import {
  agentEvents,
  oauthAccessToken,
  oauthConsent,
  oauthRefreshToken,
  user,
} from '@texivora/database/schema';
import { and, eq, exists, sql } from 'drizzle-orm';

/**
 * Whether a consent is a connection. Its first record has the connection's own
 * ID, so a consent that could not be recorded never counts as one.
 */
export function isRecorded(db: Database) {
  return exists(
    db
      .select({ id: agentEvents.id })
      .from(agentEvents)
      .where(eq(agentEvents.id, oauthConsent.referenceId)),
  );
}

/** The connection that a person has to an agent. */
export function findConnection(db: Database, userId: string, agentId: string) {
  return db
    .select({ id: oauthConsent.referenceId })
    .from(oauthConsent)
    .where(
      and(
        eq(oauthConsent.userId, userId),
        eq(oauthConsent.clientId, agentId),
        isRecorded(db),
      ),
    )
    .get();
}

/** The person a connection is for, and its agent, until it is disconnected. */
export function findConnected(
  db: Database,
  userId: string,
  connection: string,
) {
  return db
    .select({
      agentId: oauthConsent.clientId,
      id: user.id,
      name: user.name,
      email: user.email,
    })
    .from(oauthConsent)
    .innerJoin(user, eq(user.id, oauthConsent.userId))
    .where(
      and(
        eq(oauthConsent.referenceId, connection),
        eq(oauthConsent.userId, userId),
        isRecorded(db),
      ),
    )
    .get();
}

/**
 * Ends what a person let an agent do, or every agent without `agentId`, and
 * records it. A code or token only works for the connection it came from, so
 * this ends those that are still on their way too.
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
    agentId === undefined ? undefined : eq(oauthConsent.clientId, agentId),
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
        .where(and(connections, isRecorded(db))),
    ),
    db
      .delete(oauthAccessToken)
      .where(
        and(
          eq(oauthAccessToken.userId, userId),
          agentId === undefined
            ? undefined
            : eq(oauthAccessToken.clientId, agentId),
        ),
      ),
    db
      .delete(oauthRefreshToken)
      .where(
        and(
          eq(oauthRefreshToken.userId, userId),
          agentId === undefined
            ? undefined
            : eq(oauthRefreshToken.clientId, agentId),
        ),
      ),
    db.delete(oauthConsent).where(connections),
  ] as const;
}
