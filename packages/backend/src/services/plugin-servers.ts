import {
  changedItemInput,
  core,
  itemsInput,
  newItemInput,
} from '@texivora/core-plugin';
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
import {
  type CapabilityRequest,
  type FeaturePlugin,
  isSamePlugin,
  UnknownCapabilityError,
} from '@texivora/plugin-sdk';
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
import { LatexPdfs } from './latex-pdfs';
import { isInProject, ownsWorkspace } from './ownership';
import { PluginItems } from './plugin-items';
import { pluginStorage } from './plugin-storage';
import { Storage } from './storage';
import { Workspaces } from './workspaces';

/** The most that one file of a plugin can have. */
export const maximumPluginFileBytes = 25 * 1024 * 1024;
/** How many files a plugin can keep in one project, with older versions. */
const maximumPluginFiles = 1000;
const day = 24 * 60 * 60 * 1000;
/**
 * How many a plugin gets in a project each day, of those that wait until an
 * action uses them, and how long they do. That is longer than an agent's use of
 * a tool waits for someone.
 */
const maximumUploads = 200;
const uploadsStayFor = 8 * day;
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

/** Where what the core made for a plugin waits, until that opens it. */
const ofCore = 'core';

/**
 * Whether a plugin remembers the files that it has. For one that doesn't, they
 * only wait, as nothing would ever remove them.
 */
function keepsFiles({ tables }: IncludedServer) {
  return Object.keys(tables).length > 0;
}

async function fileIdOf(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/**
 * What we refused, which a plugin only hears as something that failed. It can
 * be in a plugin that another one used, so it looks through the causes.
 */
function refusalIn(cause: unknown) {
  for (let error = cause; error instanceof Error; error = error.cause) {
    if (
      error instanceof PluginRefusedError ||
      error instanceof AccessDeniedError ||
      error instanceof PayloadTooLargeError
    ) {
      return error;
    }
  }

  return undefined;
}

/** A query would get what was there before, and not say so. */
function requireUnchanged(plugin: string, holding: Holding | undefined) {
  if (holding?.isChanging(plugin)) {
    throw new PluginRefusedError({
      reason: `It uses what an earlier step changes in ${plugin}. Put it in a tool of its own.`,
    });
  }
}

/** What a plugin's server refused or failed with, as an error of the backend. */
function failureOf(cause: unknown) {
  const refused = refusalIn(cause);

  if (refused) {
    return refused;
  }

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

/** A stored file, as plugins open it. */
function openedOf(object: R2ObjectBody) {
  return {
    contentType: object.httpMetadata?.contentType ?? uploadedType,
    size: object.size,
    bytes: async () => new Uint8Array(await object.arrayBuffer()),
  };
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
  const latexPdfs = yield* LatexPdfs;
  const pluginItems = yield* PluginItems;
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

  /** Puts a file where an action of the plugin finds it. */
  const stage = Effect.fnUntraced(function* (
    projectId: string,
    plugin: string,
    bytes: Uint8Array<ArrayBuffer>,
  ) {
    if (bytes.byteLength > maximumPluginFileBytes) {
      return yield* Effect.fail(new PayloadTooLargeError(undefined));
    }

    const id = yield* Effect.promise(() => fileIdOf(bytes));

    // One that is there already is the same file.
    if (!(yield* files.exists(pluginFileKey(projectId, plugin, id)))) {
      yield* requireRoom(projectId, plugin);
      const waiting = yield* files.countNewer(
        uploadKey(projectId, plugin, ''),
        Date.now() - day,
      );

      if (waiting >= maximumUploads) {
        return yield* Effect.fail(
          new PluginRefusedError({
            reason:
              'Too many files were uploaded and not used. Try again tomorrow.',
          }),
        );
      }

      yield* files.put(uploadKey(projectId, plugin, id), bytes, uploadedType);
    }

    return id;
  });

  /** A file of a plugin. One that was just uploaded is kept from now on. */
  const openFile = Effect.fnUntraced(function* (
    projectId: string,
    server: IncludedServer,
    id: string,
    holding: Holding | undefined,
  ) {
    const { name: plugin } = server;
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

    if (keepsFiles(server)) {
      const keep = keepUpload(projectId, plugin, id);
      yield* holding ? holding.keepFile(keep) : keep;
    }

    return uploaded;
  });

  const makePdf = Effect.fnUntraced(function* (
    scope: { projectId: string; workspaceId: string },
    input: unknown,
  ) {
    const { latex: source, engine } = core.queries.makePdf.input.parse(input);
    const bytes = yield* latexPdfs.make(scope, { source, engine });
    const pdf = yield* Effect.promise(() => fileIdOf(bytes));
    yield* files.put(
      uploadKey(scope.projectId, ofCore, pdf),
      bytes,
      'application/pdf',
    );

    return { pdf };
  });

  /** Answers what plugins on the server ask the core. */
  const answerCore = Effect.fnUntraced(function* (
    scope: { projectId: string; workspaceId: string },
    { kind, name, input }: CapabilityRequest,
    holding: Holding | undefined,
  ) {
    const { projectId } = scope;

    switch (`${kind} ${name}`) {
      case 'query makePdf':
        return yield* makePdf(scope, input);
      case 'query collections':
        return yield* pluginItems.listCollections(projectId);
      case 'query items':
        return yield* pluginItems.listItems(projectId, itemsInput.parse(input));
      case 'action addItem':
        return yield* pluginItems.addItem(
          projectId,
          newItemInput.parse(input),
          holding,
        );
      case 'action changeItem':
        return yield* pluginItems.changeItem(
          projectId,
          changedItemInput.parse(input),
          holding,
        );
      default:
        return yield* Effect.fail(new UnknownCapabilityError());
    }
  });

  /**
   * Runs it, and fails with what the plugin's server threw. That has the reason
   * which another plugin gives when it used this one.
   */
  const attempt: (call: Call) => Effect.Effect<unknown, unknown, Actor> =
    Effect.fnUntraced(function* ({
      plugin,
      request,
      scope,
      allows,
      authorized,
      holding,
    }: Call) {
      const actor = yield* Actor;
      const { workspaceId, applicationId } = scope;

      /** Does something for the plugin, as the person who asked it. */
      function asPerson<A, E>(work: Effect.Effect<A, E, Actor>) {
        return Effect.runPromise(
          work.pipe(Effect.provideService(Actor, actor)),
        );
      }

      /** What the server calls a plugin that this one uses, and where. */
      function otherOf(used: FeaturePlugin) {
        const other = servers.find((server) =>
          isSamePlugin(server.plugin, used),
        );

        if (!applicationId || !other) {
          throw new Error(`${used.name} can’t be used here.`);
        }

        return [applicationId, other.id] as const;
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
              const isAllowed = await asPerson(
                allows(`${plugin.name}.${name}`),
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
              await asPerson(
                Effect.gen(function* () {
                  if (holding || !keepsFiles(plugin)) {
                    // It waits like an upload, in case the rest is not saved.
                    yield* files.put(
                      uploadKey(applicationId, plugin.name, id),
                      bytes,
                      contentType,
                    );

                    return keepsFiles(plugin)
                      ? yield* holding?.keepFile(
                          keepUpload(applicationId, plugin.name, id),
                        ) ?? Effect.void
                      : undefined;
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
                (await asPerson(openFile(applicationId, plugin, id, holding)));

              return object ? openedOf(object) : undefined;
            },
            usePlugin: async (used, request) => {
              const isOfCore = isSamePlugin(used, core);

              // A PDF is made of only what it is given.
              if (
                request.kind === 'query' &&
                !(isOfCore && request.name === 'makePdf')
              ) {
                requireUnchanged(used.name, holding);
              }

              if (applicationId && isOfCore) {
                return asPerson(
                  answerCore(
                    { projectId: applicationId, workspaceId },
                    request,
                    holding,
                  ),
                );
              }

              return asPerson(
                Effect.flatMap(
                  callOf(...otherOf(used), request, holding),
                  attempt,
                ),
              );
            },
            giveFile: async (used, { kind, name, file }) => {
              const bytes = new Uint8Array(await file.arrayBuffer());

              return asPerson(
                giveFile(...otherOf(used), { kind, name, bytes }),
              );
            },
            openFileOf: async (used, id) => {
              const object = await asPerson(
                applicationId && isSamePlugin(used, core)
                  ? files.get(uploadKey(applicationId, ofCore, id))
                  : readFile(...otherOf(used), id),
              );

              return object ? openedOf(object) : undefined;
            },
            storage: (_tables, { name }) =>
              pluginStorage(
                {
                  ...database,
                  commitSteps:
                    holding?.commitStepsOf(plugin.plugin.name) ??
                    database.commitSteps,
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
        catch: (cause) => cause,
      });
    });

  const execute = (call: Call) =>
    attempt(call).pipe(Effect.mapError(failureOf));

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

  /** One query or action of a plugin that the project has, ready to run. */
  const callOf = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    request: unknown,
    holding: Holding | undefined,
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

    return {
      plugin,
      request,
      scope: { workspaceId, applicationId: projectId, installationId },
      allows: (action) => checkpoint.allows(projectId, action),
      // Whoever changes what people can do could give themselves everything, and
      // whoever reads it would hear of what they can't see.
      authorized: sql`${isForOwner(plugin, isAction(request) ? 'actions' : 'queries') ? ownsWorkspace(actor.id, workspaceId) : isInProject(actor.id, projectId)} AND ${isThere}`,
      holding,
    } satisfies Call;
  });

  /** Runs one query or action of a plugin that the project has. */
  const run = (
    projectId: string,
    pluginId: string,
    request: unknown,
    holding?: Holding,
  ) => Effect.flatMap(callOf(projectId, pluginId, request, holding), execute);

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

  /** Gives a file to a query or an action, for someone who can use that. */
  const giveFile = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    {
      kind,
      name,
      bytes,
    }: Pick<CapabilityRequest, 'kind' | 'name'> & {
      bytes: Uint8Array<ArrayBuffer>;
    },
  ) {
    const { plugin } = yield* requirePlugin(projectId, pluginId);
    yield* requireCapability(projectId, plugin, [
      kind === 'query' ? 'queries' : 'actions',
      name,
    ]);

    return yield* stage(projectId, plugin.name, bytes);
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
    return {
      id: yield* giveFile(projectId, pluginId, {
        kind: 'action',
        name: action,
        bytes,
      }),
    };
  });

  /**
   * Gives a plugin a file that another one got or made, for two steps of the
   * same tool. What uses it says when there is none. One that waits was given
   * by whoever knows its ID, as that is made from what is in it. For one that is
   * kept, people see the ID also when they can't open it.
   */
  const passFile = Effect.fnUntraced(function* (
    projectId: string,
    { from, to, id }: { from: string; to: string; id: string },
  ) {
    const [source, target] = yield* Effect.all([
      requirePlugin(projectId, from),
      requirePlugin(projectId, to),
    ]);
    const object =
      (yield* files.get(uploadKey(projectId, source.plugin.name, id))) ??
      (yield* readFile(projectId, from, id));

    if (object) {
      const bytes = yield* Effect.promise(() => object.arrayBuffer());
      yield* stage(projectId, target.plugin.name, new Uint8Array(bytes));
    }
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

  return {
    clearUploads,
    passFile,
    readFile,
    run,
    runForWorkspace,
    uploadFile,
  };
});

/** Runs what plugins bring for the server, without knowing any of them. */
export class PluginServers extends Context.Service<PluginServers>()(
  '@texivora/backend/PluginServers',
  { make: makePluginServers },
) {
  static layer = Layer.effect(PluginServers, PluginServers.make).pipe(
    Layer.provide(Layer.mergeAll(PluginItems.layer, Workspaces.layer)),
  );
}
