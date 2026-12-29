import type { Database as Connection } from '@texivora/database';
import {
  agentSaves,
  applications,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError, agentChangeActions } from '@texivora/kernel';
import { and, desc, eq, gt, lte, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { findApprovedAgent } from '../agents/approved';
import { Actor } from './actor';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';

/**
 * How long someone can see what an agent saved by itself. After that it is
 * deleted when an agent saves something again.
 */
const lifetime = 7 * 24 * 60 * 60 * 1000;
/** How many names of what changed are kept to show. */
const shownParts = 6;
/** How many of the newest are listed, for all projects together. */
const listed = 100;

const partNames = z.strictObject({
  names: z.array(z.string()),
  /** How many there are, also those that are not named. */
  count: z.number(),
});

/**
 * Remembers what an agent saves by itself, to tell the person it works for. It
 * goes into the same write, so it never tells of something that was not saved.
 */
export function recordSave(
  db: Connection,
  {
    parts,
    ...save
  }: Pick<
    typeof agentSaves.$inferInsert,
    | 'applicationId'
    | 'ownerId'
    | 'agentId'
    | 'kind'
    | 'resourceId'
    | 'name'
    | 'requested'
  > & { parts: readonly string[] },
) {
  const now = new Date();
  const named: z.infer<typeof partNames> = {
    names: parts.slice(0, shownParts),
    count: parts.length,
  };

  return [
    db
      .delete(agentSaves)
      .where(lte(agentSaves.createdAt, new Date(now.getTime() - lifetime))),
    db.insert(agentSaves).values({
      ...save,
      id: crypto.randomUUID(),
      parts: JSON.stringify(named),
      createdAt: now,
    }),
  ];
}

/** What agents saved by themselves, for the person they work for. */
const makeAgentSaves = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const checkpoint = yield* Checkpoint;
  const execution = yield* Execution;

  /** Of what they can still change themselves, the newest first. */
  const list = Effect.fnUntraced(function* () {
    const actor = yield* Actor;
    const access = yield* checkpoint.listAccess();
    const rows = yield* query(() =>
      db
        .select({
          id: agentSaves.id,
          change: agentSaves.kind,
          resourceId: agentSaves.resourceId,
          name: agentSaves.name,
          parts: agentSaves.parts,
          requested: agentSaves.requested,
          agentId: agentSaves.agentId,
          projectId: applications.id,
          project: applications.name,
          workspaceId: workspaces.id,
          workspace: workspaces.name,
          createdAt: agentSaves.createdAt,
        })
        .from(agentSaves)
        .innerJoin(applications, eq(applications.id, agentSaves.applicationId))
        .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
        .where(
          and(
            eq(agentSaves.ownerId, actor.id),
            gt(agentSaves.createdAt, new Date(Date.now() - lifetime)),
          ),
        )
        .orderBy(desc(agentSaves.createdAt), desc(sql`${agentSaves}.rowid`))
        .limit(listed),
    );

    return rows
      .filter(({ projectId, change }) =>
        access.get(projectId)?.can(agentChangeActions[change]),
      )
      .map(({ agentId, parts, createdAt, ...row }) => ({
        ...row,
        agent: findApprovedAgent(agentId)?.name ?? agentId,
        parts: partNames.parse(JSON.parse(parts)),
        createdAt: createdAt.getTime(),
      }));
  });

  /** Takes one off the list, when the person asks for it. */
  const clear = Effect.fnUntraced(function* (id: string) {
    const actor = yield* Actor;

    // It is there to tell the person, so an agent can't make it go away.
    if (execution.agent) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const own = and(eq(agentSaves.id, id), eq(agentSaves.ownerId, actor.id));

    yield* query(() => db.delete(agentSaves).where(own));
  });

  return { list, clear };
});

export class AgentSaves extends Context.Service<AgentSaves>()(
  '@texivora/backend/AgentSaves',
  { make: makeAgentSaves },
) {
  static layer = Layer.effect(AgentSaves, AgentSaves.make);
}
