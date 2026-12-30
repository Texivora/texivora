import {
  auditEvents,
  projectPlugins,
  workspaceInstallations,
} from '@texivora/database/schema';
import { AccessDeniedError, PluginRefusedError } from '@texivora/kernel';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError, InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { advanceRules, Checkpoint, decides } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { isInProject, ownsWorkspace } from './ownership';
import { pluginStorage } from './plugin-storage';
import { pluginFileKey, Storage } from './storage';
import { Workspaces } from './workspaces';

/** The most that one file of a plugin can have. */
const maximumFileBytes = 2 * 1024 * 1024;

const refusal = z.object({ code: z.string(), reason: z.string().optional() });

/** What a plugin's server refused or failed with, as an error of the backend. */
function failureOf(cause: unknown) {
  const { data } = refusal.safeParse(cause);

  switch (data?.code) {
    case 'permission_denied':
      return new AccessDeniedError(undefined);
    case 'execution_failed':
      // Its author wrote a reason for people to read. Anything else stays here.
      return data.reason
        ? new PluginRefusedError({ reason: data.reason })
        : new DatabaseError(undefined, { cause });
    default:
      return new InvalidInputError(undefined, { cause });
  }
}

/** One query or action, with what has to be true for who asks for it. */
type Call = {
  plugin: IncludedServer;
  request: unknown;
  scope: {
    workspaceId: string;
    applicationId?: string;
    installationId: string;
  };
  /** Whether the person can use it. It is asked once, before it runs. */
  allows: (action: string) => Effect.Effect<boolean, unknown, Actor>;
  /** What is checked again with every write. */
  authorized: SQL;
};

const makePluginServers = Effect.gen(function* () {
  const applications = yield* Applications;
  const checkpoint = yield* Checkpoint;
  const database = yield* Database;
  const execution = yield* Execution;
  const files = yield* Storage;
  const servers = yield* IncludedServers;
  const workspaces = yield* Workspaces;
  const { db } = database;

  const execute = Effect.fnUntraced(function* ({
    plugin,
    request,
    scope,
    allows,
    authorized,
  }: Call) {
    const actor = yield* Actor;
    const { workspaceId, applicationId } = scope;

    return yield* Effect.tryPromise({
      try: () =>
        plugin.server.execute(request, {
          context: {
            executionId: execution.id,
            actor: { id: actor.id },
            scope,
          },
          authorize: async ({ name }) => {
            const isAllowed = await Effect.runPromise(
              allows(`${plugin.name}.${name}`).pipe(
                Effect.provideService(Actor, actor),
              ),
            );

            if (!isAllowed) {
              return false;
            }

            const [answer] = await db.all<{ allowed: number }>(
              sql`SELECT (${authorized}) AS allowed`,
            );

            return answer?.allowed === 1;
          },
          saveFile: async ({ id, bytes, contentType }) => {
            if (!applicationId || bytes.byteLength > maximumFileBytes) {
              throw new Error('Only small files of a project can be kept.');
            }

            await Effect.runPromise(
              files.put(
                pluginFileKey(applicationId, plugin.name, id),
                bytes,
                contentType,
              ),
            );
          },
          storage: (_tables, { name }) =>
            pluginStorage(database, {
              tables: plugin.tables,
              scope,
              authorized,
              after: () => [
                db.insert(auditEvents).values({
                  id: crypto.randomUUID(),
                  actorId: actor.id,
                  workspaceId,
                  applicationId,
                  operation: `${plugin.name}.${name}`,
                  executionId: execution.id,
                  agentId: execution.agent?.id,
                }),
                // It may have changed what people can do.
                ...(decides(plugin)
                  ? [advanceRules(database, workspaceId)]
                  : []),
              ],
            }),
        }),
      catch: failureOf,
    });
  });

  /** Runs one query or action of a plugin that the project has. */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    request: unknown,
  ) {
    const actor = yield* Actor;
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'workspace.viewProject',
    );
    const plugin = servers.find(({ id }) => id === pluginId);
    const [installation] = plugin?.isBuiltIn
      ? [plugin]
      : yield* database.query(() =>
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

    const { id: installationId } = installation;
    // It must still be there, and not turned off for the project.
    const isThere = plugin.isBuiltIn
      ? sql`1`
      : sql`EXISTS (SELECT 1 FROM project_plugins WHERE id = ${installationId} AND application_id = ${projectId} AND plugin_id = ${pluginId}) AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE id = ${installationId} AND enabled = 0)`;

    return yield* execute({
      plugin,
      request,
      scope: { workspaceId, applicationId: projectId, installationId },
      allows: (action) => checkpoint.allows(projectId, action),
      // Whoever changes what people can do could give themselves everything, and
      // whoever reads it would hear of what they can't see.
      authorized: sql`${decides(plugin) ? ownsWorkspace(actor.id, workspaceId) : isInProject(actor.id, projectId)} AND ${isThere}`,
    });
  });

  /**
   * The same for a plugin of a whole workspace, and for no project in
   * particular. Only its owner can.
   */
  const runForWorkspace = Effect.fnUntraced(function* (
    workspaceId: string,
    pluginId: string,
    request: unknown,
  ) {
    const actor = yield* Actor;
    yield* workspaces.requireWorkspaceOwner(workspaceId);
    const plugin = servers.find(({ id }) => id === pluginId);
    const [installation] = plugin?.isBuiltIn
      ? [plugin]
      : yield* database.query(() =>
          db
            .select({ id: workspaceInstallations.id })
            .from(workspaceInstallations)
            .where(
              and(
                eq(workspaceInstallations.workspaceId, workspaceId),
                eq(workspaceInstallations.pluginId, pluginId),
              ),
            ),
        );

    if (!plugin || !installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const { id: installationId } = installation;
    const isThere = plugin.isBuiltIn
      ? sql`1`
      : sql`EXISTS (SELECT 1 FROM workspace_installations WHERE id = ${installationId} AND workspace_id = ${workspaceId})`;

    return yield* execute({
      plugin,
      request,
      scope: { workspaceId, installationId },
      allows: () => Effect.succeed(true),
      authorized: sql`${ownsWorkspace(actor.id, workspaceId)} AND ${isThere}`,
    });
  });

  return { run, runForWorkspace };
});

/** Runs what plugins bring for the server, without knowing any of them. */
export class PluginServers extends Context.Service<PluginServers>()(
  '@texivora/backend/PluginServers',
  { make: makePluginServers },
) {
  static layer = Layer.effect(PluginServers, PluginServers.make).pipe(
    Layer.provide(Workspaces.layer),
  );
}
