import { auditEvents, projectPlugins } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import type { CapabilityRequest, ExecutionHost } from '@texivora/plugin-sdk';
import type { DrizzleStorageOptions } from '@texivora/plugin-sdk-drizzle/sqlite';
import { and, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError, InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { hasProjectPermission, ownsWorkspace } from './ownership';
import { pluginStorage } from './plugin-storage';

type Tables = DrizzleStorageOptions<unknown, Record<string, never>>['tables'];

/** What a plugin that comes with Texivora runs on the server. */
type PluginServer = {
  id: string;
  /** Goes before its actions in the audit log, such as `notes.create`. */
  name: string;
  server: {
    execute(
      request: unknown,
      host: ExecutionHost<Record<string, never>>,
    ): Promise<unknown>;
  };
  /** Where its rows are, by the name that its code uses. */
  tables: Tables;
};

/**
 * The server code of the plugins that come with Texivora. Each one has it in
 * `plugins/<name>/src/server.ts`, so adding a plugin changes nothing here.
 */
const pluginServers = Object.values(
  import.meta.glob<PluginServer>('../../../../plugins/*/src/server.ts', {
    eager: true,
    import: 'server',
  }),
);

const refusal = z.object({ code: z.string() });

/** What a plugin's server refused or failed with, as an error of the backend. */
function failureOf(cause: unknown) {
  const { data } = refusal.safeParse(cause);

  switch (data?.code) {
    case 'permission_denied':
      return new AccessDeniedError(undefined);
    case 'execution_failed':
      return new DatabaseError(undefined, { cause });
    default:
      return new InvalidInputError(undefined, { cause });
  }
}

const makePluginServers = Effect.gen(function* () {
  const applications = yield* Applications;
  const database = yield* Database;
  const execution = yield* Execution;
  const { db } = database;

  /** Runs one query or action of a plugin that the project has. */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    request: unknown,
  ) {
    const actor = yield* Actor;
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'project.view',
    );
    const plugin = pluginServers.find(({ id }) => id === pluginId);
    const [installation] = yield* database.query(() =>
      db
        .select({ id: projectPlugins.id })
        .from(projectPlugins)
        .where(
          and(
            eq(projectPlugins.applicationId, projectId),
            eq(projectPlugins.pluginId, pluginId),
          ),
        )
        .orderBy(projectPlugins.id)
        .limit(1),
    );

    if (!plugin || !installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const scope = {
      workspaceId,
      applicationId: projectId,
      installationId: installation.id,
    };

    /**
     * Whether the person may still do this, and the plugin is still there and
     * not turned off for the project. Until roles can name what a plugin
     * offers, whoever sees the project can read and only its owner can write.
     */
    function allowed(kind: CapabilityRequest['kind']) {
      const person =
        kind === 'query'
          ? hasProjectPermission(actor.id, projectId, 'project.view')
          : ownsWorkspace(actor.id, workspaceId);

      return sql`${person} AND EXISTS (SELECT 1 FROM project_plugins WHERE id = ${scope.installationId} AND application_id = ${projectId} AND plugin_id = ${pluginId}) AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE id = ${scope.installationId} AND enabled = 0)`;
    }

    return yield* Effect.tryPromise({
      try: () =>
        plugin.server.execute(request, {
          context: {
            executionId: execution.id,
            actor: { id: actor.id },
            scope,
          },
          authorize: async ({ kind }) => {
            const [answer] = await db.all<{ allowed: number }>(
              sql`SELECT (${allowed(kind)}) AS allowed`,
            );

            return answer?.allowed === 1;
          },
          storage: (_tables, { kind, name }) =>
            pluginStorage(database, {
              tables: plugin.tables,
              scope,
              authorized: allowed(kind),
              audit: () =>
                db.insert(auditEvents).values({
                  id: crypto.randomUUID(),
                  actorId: actor.id,
                  workspaceId,
                  applicationId: projectId,
                  operation: `${plugin.name}.${name}`,
                  executionId: execution.id,
                  agentId: execution.agent?.id,
                }),
            }),
        }),
      catch: failureOf,
    });
  });

  return { run };
});

/** Runs what plugins bring for the server, without knowing any of them. */
export class PluginServers extends Context.Service<PluginServers>()(
  '@texivora/backend/PluginServers',
  { make: makePluginServers },
) {
  static layer = Layer.effect(PluginServers, PluginServers.make);
}
