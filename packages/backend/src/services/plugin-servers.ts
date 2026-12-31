import {
  auditEvents,
  projectPlugins,
  workspaceInstallations,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  PayloadTooLargeError,
  PluginRefusedError,
  pluginFileKey,
} from '@texivora/kernel';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError, InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { advanceRules, Checkpoint, decides, isForOwner } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import type { Holding } from './held-commits';
import { type IncludedServer, IncludedServers } from './included-servers';
import { isInProject, ownsWorkspace } from './ownership';
import { pluginStorage } from './plugin-storage';
import { Storage } from './storage';
import { Workspaces } from './workspaces';

/** The most that one file of a plugin can have. */
export const maximumPluginFileBytes = 25 * 1024 * 1024;
/** How many files a plugin can keep in one project, with older versions. */
const maximumPluginFiles = 1000;
/**
 * How many can wait in a project until an action uses them, and how long. That
 * is longer than an agent's use of a tool waits for someone.
 */
const maximumUploads = 200;
const uploadsStayFor = 8 * 24 * 60 * 60 * 1000;
/** Someone gives a file for an action before that runs, so its type is open. */
const uploadedType = 'application/octet-stream';

function isAction(request: unknown) {
  return z.object({ kind: z.literal('action') }).safeParse(request).success;
}

const refusal = z.object({ code: z.string(), reason: z.string().optional() });

/** Apart from all files that are kept, so that these can be cleared together. */
const allUploads = 'uploads/';

/**
 * Where a file waits for the action that it was uploaded for. One that is
 * refused leaves it there, where it takes no room of the project.
 */
function uploadKey(projectId: string, plugin: string, id: string) {
  return `${allUploads}${projectId}/${plugin}/${id}`;
}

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
  /** Saves what it writes some other way, such as together with others. */
  holding?: Holding | undefined;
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

  const requireRoom = Effect.fnUntraced(function* (
    projectId: string,
    plugin: string,
  ) {
    const kept = yield* files.count(pluginFileKey(projectId, plugin, ''));

    if (kept >= maximumPluginFiles) {
      return yield* Effect.fail(
        new PluginRefusedError({
          reason: 'This project has no room for more files.',
        }),
      );
    }
  });

  /** Moves a file that waits to those that the project keeps. */
  const keepUpload = Effect.fnUntraced(function* (
    projectId: string,
    plugin: string,
    id: string,
  ) {
    const key = pluginFileKey(projectId, plugin, id);
    const isKept = yield* files.exists(key);
    const upload = uploadKey(projectId, plugin, id);
    const uploaded = yield* files.get(upload);

    if (!uploaded) {
      return isKept
        ? undefined
        : yield* Effect.fail(
            new PluginRefusedError({
              reason: 'A file is not there any more. Upload it again.',
            }),
          );
    }

    if (!isKept) {
      yield* requireRoom(projectId, plugin);
    }

    const bytes = yield* Effect.promise(() => uploaded.arrayBuffer());
    yield* files.put(
      key,
      new Uint8Array(bytes),
      uploaded.httpMetadata?.contentType ?? uploadedType,
    );
    yield* files.remove(upload);
  });

  /** A file of a plugin. One that was just uploaded is kept from now on. */
  const openFile = Effect.fnUntraced(function* (
    projectId: string,
    plugin: string,
    id: string,
    holding: Holding | undefined,
  ) {
    const kept = yield* files.get(pluginFileKey(projectId, plugin, id));

    if (kept) {
      return kept;
    }

    const uploaded = yield* files.get(uploadKey(projectId, plugin, id));

    if (
      !uploaded ||
      uploaded.uploaded.getTime() < Date.now() - uploadsStayFor
    ) {
      return null;
    }

    const keep = keepUpload(projectId, plugin, id);
    yield* holding ? holding.keepFile(keep) : keep;

    return uploaded;
  });

  const execute = Effect.fnUntraced(function* ({
    plugin,
    request,
    scope,
    allows,
    authorized,
    holding,
  }: Call) {
    const actor = yield* Actor;
    const { workspaceId, applicationId } = scope;
    // The plugin only hears that it did not work, and people should hear why.
    let refused: PluginRefusedError | undefined;

    /** Does something with files for the plugin. */
    function withFiles<A, E>(work: Effect.Effect<A, E>) {
      return Effect.runPromise(
        work.pipe(
          Effect.tapError((error) =>
            Effect.sync(() => {
              refused = error instanceof PluginRefusedError ? error : undefined;
            }),
          ),
        ),
      );
    }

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
            if (!applicationId || bytes.byteLength > maximumPluginFileBytes) {
              throw new Error('Only smaller files of a project can be kept.');
            }

            const key = pluginFileKey(applicationId, plugin.name, id);
            await withFiles(
              Effect.gen(function* () {
                if (holding) {
                  // It waits like an upload, in case the rest is not saved.
                  yield* files.put(
                    uploadKey(applicationId, plugin.name, id),
                    bytes,
                    contentType,
                  );

                  return yield* holding.keepFile(
                    keepUpload(applicationId, plugin.name, id),
                  );
                }

                if (!(yield* files.exists(key))) {
                  yield* requireRoom(applicationId, plugin.name);
                }

                yield* files.put(key, bytes, contentType);
              }),
            );
          },
          openFile: async (id) => {
            const object =
              applicationId &&
              (await withFiles(
                openFile(applicationId, plugin.name, id, holding),
              ));

            return object
              ? {
                  contentType: object.httpMetadata?.contentType ?? uploadedType,
                  size: object.size,
                  bytes: async () => new Uint8Array(await object.arrayBuffer()),
                }
              : undefined;
          },
          storage: (_tables, { name }) =>
            pluginStorage(
              {
                ...database,
                commitSteps: holding?.commitSteps ?? database.commitSteps,
              },
              {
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
              },
            ),
        }),
      catch: (cause) => refused ?? failureOf(cause),
    });
  });

  /** The plugin with this ID, if the project has it, for someone in there. */
  const requirePlugin = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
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
                sql`NOT EXISTS (SELECT 1 FROM plugin_installations WHERE id = ${projectPlugins.id} AND enabled = 0)`,
              ),
            )
            .orderBy(projectPlugins.id)
            .limit(1),
        );

    if (!plugin || !installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return { workspaceId, plugin, installationId: installation.id };
  });

  /** Runs one query or action of a plugin that the project has. */
  const run = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    request: unknown,
    holding?: Holding,
  ) {
    const actor = yield* Actor;
    const { workspaceId, plugin, installationId } = yield* requirePlugin(
      projectId,
      pluginId,
    );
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
      authorized: sql`${isForOwner(plugin, isAction(request) ? 'actions' : 'queries') ? ownsWorkspace(actor.id, workspaceId) : isInProject(actor.id, projectId)} AND ${isThere}`,
      holding,
    });
  });

  /** Whether someone can use this one of a plugin, which has to have it. */
  const requireCapability = Effect.fnUntraced(function* (
    projectId: string,
    { name, plugin }: IncludedServer,
    [kind, capability]: ['queries' | 'actions', string | undefined],
  ) {
    const { [capability ?? '']: found } = plugin[kind] ?? {};

    if (
      !found ||
      found.browser ||
      !(yield* checkpoint.allows(projectId, `${name}.${capability}`))
    ) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }
  });

  /**
   * Keeps a file that someone gives to an action, who has to be able to use
   * that. The action gets the ID, and decides what to do with the file, which
   * is only kept once the action opens it.
   */
  const uploadFile = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    { action, bytes }: { action: string; bytes: Uint8Array<ArrayBuffer> },
  ) {
    const { plugin } = yield* requirePlugin(projectId, pluginId);
    yield* requireCapability(projectId, plugin, ['actions', action]);

    if (bytes.byteLength > maximumPluginFileBytes) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const digest = yield* Effect.promise(() =>
      crypto.subtle.digest('SHA-256', bytes),
    );
    const id = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    const key = pluginFileKey(projectId, plugin.name, id);

    // One that is there already is the same file.
    if (!(yield* files.exists(key))) {
      yield* requireRoom(projectId, plugin.name);
      const waiting = yield* files.count(uploadKey(projectId, plugin.name, ''));

      if (waiting >= maximumUploads) {
        return yield* Effect.fail(
          new PluginRefusedError({
            reason:
              'Too many files were uploaded and not used. Try again in a few days.',
          }),
        );
      }

      yield* files.put(
        uploadKey(projectId, plugin.name, id),
        bytes,
        uploadedType,
      );
    }

    return { id };
  });

  /** What is in a file of a plugin that lets people get those. */
  const readFile = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    file: string,
  ) {
    const { plugin } = yield* requirePlugin(projectId, pluginId);
    yield* requireCapability(projectId, plugin, ['queries', plugin.filesNeed]);

    return (
      (yield* files.get(pluginFileKey(projectId, plugin.name, file))) ??
      // Someone can look at what an agent uploaded before they accept it.
      (yield* files.get(uploadKey(projectId, plugin.name, file)))
    );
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

  /** Removes what was uploaded in every project, and what nothing used. */
  const clearUploads = () =>
    files.removeOlder(allUploads, Date.now() - uploadsStayFor);

  return { clearUploads, readFile, run, runForWorkspace, uploadFile };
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
