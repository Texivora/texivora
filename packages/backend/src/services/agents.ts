import { oauthConsent } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import {
  agentAddress,
  agentPrompt,
  agentSetups,
  findApprovedAgent,
} from '../agents/approved';
import { disconnectStatements, isRecorded } from '../agents/connections';
import { agentPermissions } from '../agents/permissions';
import { Config } from '../config/config';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';

const makeAgents = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const execution = yield* Execution;
  const { BETTER_AUTH_URL } = yield* Config;

  /** What the consent screen says about the agent that asks. */
  const describe = Effect.fnUntraced(function* (id: string, scope: string) {
    const actor = yield* Actor;
    const agent = findApprovedAgent(id);

    if (!agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      ...agent,
      permissions: agentPermissions(scope),
      userEmail: actor.email,
    };
  });

  /** The agents the person connected, and how to connect one. */
  const list = Effect.fnUntraced(function* () {
    const actor = yield* Actor;
    const connections = yield* query(() =>
      db
        .select({ id: oauthConsent.clientId, since: oauthConsent.createdAt })
        .from(oauthConsent)
        .where(and(eq(oauthConsent.userId, actor.id), isRecorded(db)))
        // Its time is in whole seconds, so two can have the same one.
        .orderBy(asc(oauthConsent.createdAt), asc(sql`${oauthConsent}.rowid`)),
    );

    const address = agentAddress(new URL(BETTER_AUTH_URL).origin);

    return {
      connected: connections.map(({ id, since }) => ({
        id,
        // An agent that is no longer approved has no access, but still shows.
        name: findApprovedAgent(id)?.name ?? id,
        connectedAt: since.getTime(),
      })),
      prompt: agentPrompt(address),
      setups: agentSetups(address),
    };
  });

  const disconnect = Effect.fnUntraced(function* (id: string) {
    const actor = yield* Actor;
    // Only ever the person's own connections, so there is nothing to refuse.
    yield* commit(
      sql`1`,
      disconnectStatements(db, {
        userId: actor.id,
        agentId: id,
        executionId: execution.id,
      }),
    );
  });

  return { describe, list, disconnect };
});

export class Agents extends Context.Service<Agents>()(
  '@texivora/backend/Agents',
  { make: makeAgents },
) {
  static layer = Layer.effect(Agents, Agents.make);
}
