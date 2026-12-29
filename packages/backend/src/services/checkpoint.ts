import { core, rule } from '@texivora/core-plugin';
import {
  applications,
  projectPlugins,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import {
  contributionsTo,
  isSamePlugin,
  resolveCapability,
} from '@texivora/plugin-sdk';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { pluginStorage } from './plugin-storage';

const rules = z.array(rule);

/** Whether a plugin decides what people can do. */
export function decides({ plugin }: IncludedServer) {
  return contributionsTo(plugin, core, 'checkpoint').length > 0;
}

/**
 * Asks the plugins that decide what people can do, before everything they do.
 * It knows none of them. The roles of the kernel are checked beside it, until a
 * plugin has those too.
 */
const makeCheckpoint = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const servers = yield* IncludedServers;
  const { db } = database;
  const deciding = servers.filter(decides);
  // One request asks once for each project.
  const known = new Map<string, readonly string[]>();

  /** What the person can't do in the project, by the names of the actions. */
  const readRefused = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const key = `${actor.id} ${projectId}`;
    const before = known.get(key);

    if (before) {
      return before;
    }

    const installed = yield* database.query(() =>
      db
        .select({
          id: projectPlugins.id,
          pluginId: projectPlugins.pluginId,
          workspaceId: workspaces.id,
          ownerId: workspaces.ownerId,
          rulesRevision: workspaces.rulesRevision,
        })
        .from(projectPlugins)
        .innerJoin(
          applications,
          eq(applications.id, projectPlugins.applicationId),
        )
        .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
        .where(
          and(
            eq(projectPlugins.applicationId, projectId),
            // Only its owner can add or remove one of the workspace. One of a
            // project could be removed by those that it is there to stop.
            eq(projectPlugins.forWorkspace, true),
            inArray(
              projectPlugins.pluginId,
              deciding.map(({ id }) => id),
            ),
          ),
        ),
    );
    const refused: string[] = [];

    for (const {
      id,
      pluginId,
      workspaceId,
      ownerId,
      rulesRevision,
    } of installed) {
      const server = deciding.find((candidate) => candidate.id === pluginId);

      if (!server || ownerId === actor.id) {
        continue;
      }

      // Every write of this request then checks that no rule changed since.
      database.expectRules(workspaceId, rulesRevision);
      const scope = {
        workspaceId,
        applicationId: projectId,
        installationId: id,
      };

      const answers = yield* Effect.tryPromise({
        try: () =>
          Promise.all(
            contributionsTo(server.plugin, core, 'checkpoint').map(
              async ({ value }) => {
                const { owner, name } = resolveCapability(
                  server.plugin,
                  value.decides,
                );

                // It could name a query of another plugin, which has not said
                // that it decides.
                if (!isSamePlugin(owner, server.plugin)) {
                  throw new Error('A plugin decides with a query of its own.');
                }

                return rules.parse(
                  await server.server.execute(
                    {
                      kind: 'query',
                      name,
                      input: { id: actor.id, projectId },
                    },
                    {
                      context: {
                        executionId: execution.id,
                        actor: { id: actor.id },
                        scope,
                      },
                      // The core asks, and not the person.
                      authorize: async () => true,
                      storage: () =>
                        pluginStorage(database, {
                          tables: server.tables,
                          scope,
                          authorized: sql`0`,
                        }),
                    },
                  ),
                );
              },
            ),
          ),
        catch: (cause) => new DatabaseError(undefined, { cause }),
      });

      refused.push(...answers.flat().map(({ action }) => action));
    }

    known.set(key, refused);

    return refused;
  });

  /**
   * Stops what a plugin refuses. If one can't answer, nobody but the owner gets
   * further.
   */
  const require = Effect.fnUntraced(function* (
    projectId: string,
    actions: string | readonly string[],
  ) {
    if (deciding.length === 0) {
      return;
    }

    const refused = yield* readRefused(projectId);

    if ([actions].flat().some((action) => refused.includes(action))) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }
  });

  return { require };
});

export class Checkpoint extends Context.Service<Checkpoint>()(
  '@texivora/backend/Checkpoint',
  { make: makeCheckpoint },
) {
  static layer = Layer.effect(Checkpoint, Checkpoint.make);
}
