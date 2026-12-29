import { core, rule } from '@texivora/core-plugin';
import {
  applications,
  workspaceInstallations,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import {
  contributionsTo,
  isSamePlugin,
  resolveCapability,
} from '@texivora/plugin-sdk';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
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
 * Marks that what people can do may have changed, if this plugin of the
 * workspace decides it. Writes that were checked before that then fail.
 */
export function advanceRules(
  { db }: Database['Service'],
  workspaceId: string,
  pluginId: string,
) {
  return db
    .update(workspaces)
    .set({ rulesRevision: sql`${workspaces.rulesRevision} + 1` })
    .where(
      and(
        eq(workspaces.id, workspaceId),
        sql`EXISTS (SELECT 1 FROM workspace_installations WHERE workspace_id = ${workspaceId} AND plugin_id = ${pluginId} AND decides = 1)`,
      ),
    );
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
          installation: {
            id: workspaceInstallations.id,
            pluginId: workspaceInstallations.pluginId,
          },
          workspaceId: workspaces.id,
          ownerId: workspaces.ownerId,
          rulesRevision: workspaces.rulesRevision,
        })
        .from(applications)
        .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
        // Only its owner can add or remove one of the workspace. One of a
        // project could be removed by those that it is there to stop.
        .leftJoin(
          workspaceInstallations,
          and(
            eq(workspaceInstallations.workspaceId, workspaces.id),
            or(
              eq(workspaceInstallations.decides, true),
              inArray(
                workspaceInstallations.pluginId,
                deciding.map(({ id }) => id),
              ),
            ),
          ),
        )
        .where(eq(applications.id, projectId)),
    );
    const refused: string[] = [];

    for (const {
      installation,
      workspaceId,
      ownerId,
      rulesRevision,
    } of installed) {
      if (ownerId === actor.id) {
        break;
      }

      // Every write of this request then checks that no rule changed since,
      // also when nothing decides yet.
      database.expectRules(workspaceId, rulesRevision);

      if (!installation) {
        continue;
      }

      const { id, pluginId } = installation;
      const server = deciding.find((candidate) => candidate.id === pluginId);

      // It decided before, and this version of the backend lacks it.
      if (!server) {
        return yield* Effect.fail(new AccessDeniedError(undefined));
      }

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
