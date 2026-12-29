import {
  AccessDeniedError,
  type AgentAccess,
  AgentAccessError,
  defaultAgentAccess,
} from '@texivora/kernel';
import { sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Actor } from './actor';
import { recordSave } from './agent-saves';
import { Database } from './database';
import { Execution } from './execution';

/** What a person chose for their own agents, or null when they never did. */
export function chosenAccess(actorId: string) {
  return sql<AgentAccess | null>`(SELECT access FROM agent_access_choices WHERE actor_id = ${actorId} ORDER BY created_at DESC, rowid DESC LIMIT 1)`;
}

/**
 * How a person's agents work in a project: the project's choice, else the
 * workspace's, else their own.
 */
function accessIn(actorId: string, projectId: string) {
  return sql<AgentAccess>`(SELECT coalesce(applications.agent_access, workspaces.agent_access, ${chosenAccess(actorId)}, ${defaultAgentAccess}) FROM applications INNER JOIN workspaces ON workspaces.id = applications.workspace_id WHERE applications.id = ${projectId})`;
}

export const readAgentAccess = Effect.fnUntraced(function* (projectId: string) {
  const actor = yield* Actor;
  const { db, query } = yield* Database;
  const row = yield* query(() =>
    db.get<{ access: AgentAccess | null }>(
      sql`SELECT ${accessIn(actor.id, projectId)} AS access`,
    ),
  );

  // Someone who may not open the project is refused before they get here.
  return row?.access ?? 'draft';
});

/**
 * Lets an agent save its own work where the person allows it, which can take
 * their words. The write repeats the check with `allowed`, and tells the person
 * with the statements of `record`.
 */
export const requireApplying = Effect.fnUntraced(function* (
  projectId: string,
  requested: string | undefined,
) {
  const actor = yield* Actor;
  const { agent } = yield* Execution;
  const { db } = yield* Database;

  // A person accepts a draft, which says what they looked at.
  if (!agent) {
    return yield* Effect.fail(new AccessDeniedError(undefined));
  }

  const access = yield* readAgentAccess(projectId);

  if (access === 'draft' || (access === 'ask' && !requested)) {
    return yield* Effect.fail(new AgentAccessError({ access }));
  }

  return {
    allowed: sql`${accessIn(actor.id, projectId)} = ${access}`,
    record: (
      save: Pick<
        Parameters<typeof recordSave>[1],
        'kind' | 'resourceId' | 'name' | 'parts'
      >,
    ) =>
      recordSave(db, {
        ...save,
        applicationId: projectId,
        ownerId: actor.id,
        agentId: agent.id,
        requested,
      }),
  };
});

/**
 * What the write that installs a plugin needs when an agent does it: that it
 * still may, and a record for the person. A person needs neither.
 */
export const installingPlugin = Effect.fnUntraced(function* (
  projectId: string,
  plugin: { id: string; name: string },
) {
  const actor = yield* Actor;
  const { agent } = yield* Execution;
  const { db } = yield* Database;

  if (!agent) {
    return { allowed: sql`TRUE`, statements: [] };
  }

  return {
    allowed: sql`${accessIn(actor.id, projectId)} <> 'draft'`,
    statements: recordSave(db, {
      applicationId: projectId,
      ownerId: actor.id,
      agentId: agent.id,
      kind: 'plugin',
      resourceId: plugin.id,
      name: plugin.name,
      parts: [],
    }),
  };
});

/** That an agent may save its work, for the write that does it. */
export type Applying = Effect.Success<ReturnType<typeof requireApplying>>;
