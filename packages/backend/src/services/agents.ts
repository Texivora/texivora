import {
  agentAccessChoices,
  applications,
  auditEvents,
  oauthConsent,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  type AgentAccess,
  agentAccessIn,
  defaultAgentAccess,
} from '@texivora/kernel';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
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
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { ownsWorkspace } from './ownership';

const makeAgents = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const execution = yield* Execution;
  const applicationsService = yield* Applications;
  const { BETTER_AUTH_URL } = yield* Config;

  /** An agent never decides how much it may do. */
  const requirePerson = Effect.suspend(() =>
    execution.agent
      ? Effect.fail(new AccessDeniedError(undefined))
      : Effect.void,
  );

  /** What a person chose for their own agents, or nothing yet. */
  function chosenAccess(actorId: string) {
    return db
      .select({ access: agentAccessChoices.access })
      .from(agentAccessChoices)
      .where(eq(agentAccessChoices.actorId, actorId))
      .orderBy(
        desc(agentAccessChoices.createdAt),
        desc(sql`${agentAccessChoices}.rowid`),
      )
      .limit(1);
  }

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

    const [chosen] = yield* query(() => chosenAccess(actor.id));
    const address = agentAddress(new URL(BETTER_AUTH_URL).origin);

    return {
      connected: connections.map(({ id, since }) => ({
        id,
        // An agent that is no longer approved has no access, but still shows.
        name: findApprovedAgent(id)?.name ?? id,
        connectedAt: since.getTime(),
      })),
      access: chosen?.access ?? defaultAgentAccess,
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

  /** How the person's agents work in a project. */
  const accessIn = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const [choices] = yield* query(() =>
      db
        .select({
          project: applications.agentAccess,
          workspace: workspaces.agentAccess,
          person: sql<AgentAccess | null>`(${chosenAccess(actor.id)})`,
        })
        .from(applications)
        .innerJoin(workspaces, eq(applications.workspaceId, workspaces.id))
        .where(eq(applications.id, projectId)),
    );

    if (!choices) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return agentAccessIn(choices);
  });

  const setAccess = Effect.fnUntraced(function* (access: AgentAccess) {
    yield* requirePerson;
    const actor = yield* Actor;
    yield* commit(sql`1`, [
      db.insert(agentAccessChoices).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        access,
        executionId: execution.id,
      }),
    ]);

    return { access };
  });

  const setWorkspaceAccess = Effect.fnUntraced(function* (
    workspaceId: string,
    access: AgentAccess | null,
  ) {
    yield* requirePerson;
    const actor = yield* Actor;
    yield* commit(ownsWorkspace(actor.id, workspaceId), [
      db
        .update(workspaces)
        .set({ agentAccess: access })
        .where(eq(workspaces.id, workspaceId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId,
        operation: 'workspace.agent_access_changed',
        executionId: execution.id,
      }),
    ]);

    return { access };
  });

  const setProjectAccess = Effect.fnUntraced(function* (
    projectId: string,
    access: AgentAccess | null,
  ) {
    yield* requirePerson;
    const actor = yield* Actor;
    const { workspaceId } = yield* applicationsService.requireApplication(
      projectId,
      'manage',
    );
    yield* commit(ownsWorkspace(actor.id, workspaceId), [
      db
        .update(applications)
        .set({ agentAccess: access })
        .where(eq(applications.id, projectId)),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId,
        applicationId: projectId,
        operation: 'project.agent_access_changed',
        executionId: execution.id,
      }),
    ]);

    return { access };
  });

  return {
    describe,
    list,
    disconnect,
    accessIn,
    setAccess,
    setWorkspaceAccess,
    setProjectAccess,
  };
});

export class Agents extends Context.Service<Agents>()(
  '@texivora/backend/Agents',
  { make: makeAgents },
) {
  static layer = Layer.effect(Agents, Agents.make);
}
