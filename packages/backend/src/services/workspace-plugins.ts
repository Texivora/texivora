import type { Database as DatabaseClient } from '@texivora/database';
import {
  auditEvents,
  pluginInstallations,
  projectPlugins,
  applications as projects,
  workspacePlugins,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  iconDrawing,
  iconName,
  WorkspacePluginError,
} from '@texivora/kernel';
import { loadPlugin } from '@texivora/plugin-sdk';
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { InvalidInputError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { packKeys } from './icons';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';
import { Storage } from './storage';

export type WorkspacePlugin = typeof workspacePlugins.$inferSelect;

const drawnIcons = z.record(iconName, iconDrawing);

/** What the owner of a workspace can change about a plugin of theirs. */
export const pluginChanges = z.strictObject({
  /** The texts that the plugin's own form asks for. */
  details: z.record(z.string(), z.unknown()),
  /** The projects that can use it, or null for all of the workspace. */
  projects: z.array(z.uuid()).min(1).max(1000).nullable(),
});

/** A plugin's definition as it was stored. */
export function readDefinition(definition: string) {
  const { editable, ...plugin } = JSON.parse(definition);

  if (!editable) {
    return loadPlugin(plugin);
  }

  // Packs stored before `edits` have a list of names instead. It has the
  // author only for icons that the workspace brought itself.
  const isOwn = editable.includes('author');

  return loadPlugin({
    edits: {
      name: true,
      author: isOwn,
      about: { description: true, sections: isOwn },
      icons: isOwn && { license: true, count: true },
    },
    ...plugin,
  });
}

const projectIds = z.array(z.string()).nullable();

function readProjects(projects: string | null) {
  return projectIds.parse(projects && JSON.parse(projects));
}

/** Whether nothing about a plugin was changed since it was read. */
export function isStill({ id, version, definition }: WorkspacePlugin) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${id} AND status = 'ready' AND version = ${version} AND definition = ${definition})`;
}

/** Whether this version of a plugin is there for a project, in a write batch. */
export function offersPlugin(
  { id, digest }: Pick<WorkspacePlugin, 'id' | 'digest'>,
  projectId: string,
) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${id} AND digest = ${digest} AND status = 'ready' AND (projects IS NULL OR EXISTS (SELECT 1 FROM json_each(projects) WHERE value = ${projectId})))`;
}

/** Whether this version of a plugin is there for every project. */
export function offersPluginToAll({
  id,
  digest,
}: Pick<WorkspacePlugin, 'id' | 'digest'>) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${id} AND digest = ${digest} AND status = 'ready' AND workspace_id IS NOT NULL AND projects IS NULL)`;
}

/** Records a plugin as installed in a project, if it is not there yet. */
export function insertInstallation(
  db: DatabaseClient,
  installation: Pick<
    typeof pluginInstallations.$inferInsert,
    'applicationId' | 'pluginId' | 'releaseVersion' | 'artifactDigest'
  >,
) {
  return db
    .insert(pluginInstallations)
    .values({ id: crypto.randomUUID(), ...installation });
}

/** The plugins a workspace has for its own projects, whatever they bring. */
const makeWorkspacePlugins = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const storage = yield* Storage;

  /** Who asks, for a project in a workspace they own. */
  const scope = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.manageProject',
    );
    const { workspaceId } = project;

    return {
      workspaceId,
      actor,
      authorized: ownsWorkspace(actor.id, workspaceId),
      audit: (
        operation: `workspace_plugin.${'added' | 'changed' | 'deleted' | 'discarded' | 'installed' | 'removed'}`,
      ) =>
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId,
          applicationId: projectId,
          operation,
          executionId: execution.id,
          agentId: execution.agent?.id,
        }),
    };
  });

  /** One of the workspace's plugins, in the state it has to be in. */
  const requirePlugin = Effect.fnUntraced(function* (
    workspaceId: string,
    pluginId: string,
    status: 'adding' | 'ready',
  ) {
    const [plugin] = yield* query(() =>
      db
        .select()
        .from(workspacePlugins)
        .where(
          and(
            eq(workspacePlugins.id, pluginId),
            eq(workspacePlugins.workspaceId, workspaceId),
            eq(workspacePlugins.status, status),
          ),
        ),
    );

    return plugin ?? (yield* Effect.fail(new AccessDeniedError(undefined)));
  });

  /**
   * Removes the files of plugins that are gone. One that is still there keeps
   * them, because it can have been finished while others were cleared. Files
   * that stay behind cost little, so this never fails what it is for.
   */
  function removeFiles(plugins: readonly { digest: string; icons: number }[]) {
    return query(() =>
      db
        .select({ digest: workspacePlugins.digest })
        .from(workspacePlugins)
        .where(
          inArray(
            workspacePlugins.digest,
            plugins.map(({ digest }) => digest),
          ),
        ),
    ).pipe(
      Effect.andThen((kept) =>
        Effect.forEach(
          plugins.filter(
            ({ digest }) => !kept.some((plugin) => plugin.digest === digest),
          ),
          (plugin) => storage.remove(packKeys(plugin)),
        ),
      ),
      Effect.catch(() =>
        Effect.sync(() =>
          execution.logger.diagnostic('workspace_plugin.cleanup_failed'),
        ),
      ),
    );
  }

  /** Refuses when projects have it installed, other than the `allowed` ones. */
  const refuseUsed = Effect.fnUntraced(function* (
    pluginId: string,
    allowed: readonly string[] = [],
  ) {
    const used = yield* query(() =>
      db
        .select({
          id: projects.id,
          name: projects.name,
          forWorkspace: projectPlugins.forWorkspace,
        })
        .from(projectPlugins)
        .innerJoin(projects, eq(projects.id, projectPlugins.applicationId))
        .where(eq(projectPlugins.pluginId, pluginId)),
    );
    // One for the whole workspace is also for projects that are made later.
    const refused = used.filter(
      ({ id, forWorkspace }) => forWorkspace || !allowed.includes(id),
    );

    if (refused.length > 0) {
      return yield* Effect.fail(
        new WorkspacePluginError({
          reason: 'used',
          projects: refused.map(({ name }) => name),
        }),
      );
    }
  });

  /**
   * Changes what a plugin says about itself and which projects can use it.
   * One that has it installed cannot be left out.
   */
  const changePlugin = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    changes: z.infer<typeof pluginChanges>,
  ) {
    const { audit, authorized, workspaceId } = yield* scope(projectId);
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'ready');
    const { projects: allowedProjects, details } = changes;

    // Its form has what an owner can type. How many icons it has also changes,
    // but only with the icons.
    const changed = yield* Effect.try({
      try: () => {
        const definition = readDefinition(plugin.definition);

        return definition.edit(definition.editForm().schema.parse(details));
      },
      catch: (cause) => new InvalidInputError(undefined, { cause }),
    });
    const allowed = allowedProjects && JSON.stringify(allowedProjects);
    const refuseLeftOut = allowedProjects
      ? refuseUsed(pluginId, allowedProjects)
      : Effect.void;

    yield* refuseLeftOut;
    yield* commit(
      sql`${authorized} AND ${isStill(plugin)} AND (${allowed} IS NULL OR (NOT EXISTS (SELECT 1 FROM json_each(${allowed}) WHERE value NOT IN (SELECT id FROM applications WHERE workspace_id = ${workspaceId})) AND NOT EXISTS (SELECT 1 FROM project_plugins WHERE plugin_id = ${pluginId} AND (for_workspace = 1 OR application_id NOT IN (SELECT value FROM json_each(${allowed}))))))`,
      [
        db
          .update(workspacePlugins)
          .set({
            definition: JSON.stringify(changed),
            projects: allowed,
          })
          .where(eq(workspacePlugins.id, pluginId)),
        audit('workspace_plugin.changed'),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // A project can have installed it since the check above.
        (denied) => refuseLeftOut.pipe(Effect.andThen(Effect.fail(denied))),
      ),
    );

    return { name: changed.name };
  });

  /** Deletes a plugin of the workspace that no project has installed. */
  const deletePlugin = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    const { audit, authorized, workspaceId } = yield* scope(projectId);
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'ready');

    yield* refuseUsed(pluginId);
    yield* commit(
      sql`${authorized} AND NOT EXISTS (SELECT 1 FROM project_plugins WHERE plugin_id = ${pluginId})`,
      [
        db
          .delete(workspacePlugins)
          .where(
            and(
              eq(workspacePlugins.id, pluginId),
              ne(workspacePlugins.status, 'adding'),
            ),
          ),
        audit('workspace_plugin.deleted'),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // A project can have installed it since the check above.
        (denied) =>
          refuseUsed(pluginId).pipe(Effect.andThen(Effect.fail(denied))),
      ),
    );
    yield* removeFiles([plugin]);
  });

  /**
   * The plugins a workspace has, and which of them a project can install. One
   * that came with Texivora takes the place of the same one in the workspace,
   * unless that is installed for every project.
   */
  const listReady = Effect.fnUntraced(function* (
    workspaceId: string,
    projectId: string,
  ) {
    const actor = yield* Actor;
    const rows = yield* query(() =>
      db
        .select({
          row: workspacePlugins,
          owned: sql<number>`${ownsWorkspace(actor.id, workspaceId)}`,
          everywhere:
            sql`EXISTS (SELECT 1 FROM workspace_installations WHERE workspace_id = ${workspaceId} AND plugin_id = workspace_plugins.id)`.mapWith(
              Boolean,
            ),
        })
        .from(workspacePlugins)
        .where(
          and(
            or(
              eq(workspacePlugins.workspaceId, workspaceId),
              and(
                isNull(workspacePlugins.workspaceId),
                sql`EXISTS (SELECT 1 FROM plugin_installations WHERE plugin_id = ${workspacePlugins.id} AND application_id = ${projectId})`,
              ),
            ),
            eq(workspacePlugins.status, 'ready'),
          ),
        ),
    );
    const included = rows
      .filter(({ row }) => row.workspaceId === null)
      .map(({ row }) => row.origin);
    const installed = rows
      .filter(({ everywhere }) => everywhere)
      .map(({ row }) => row.origin);
    const listed = rows.filter(
      ({ row, everywhere }) =>
        row.workspaceId === null ||
        everywhere ||
        !included.includes(row.origin),
    );

    return yield* Effect.forEach(listed, ({ row, owned }) =>
      parseInput(drawnIcons, JSON.parse(row.drawings)).pipe(
        Effect.map((drawings) => {
          const plugin = readDefinition(row.definition);
          const allowed = readProjects(row.projects);

          return {
            ...row,
            // It names the page of a plugin, which the workspace's own keeps.
            origin:
              row.workspaceId === null && installed.includes(row.origin)
                ? null
                : row.origin,
            drawings,
            plugin,
            offered: allowed === null || allowed.includes(projectId),
            // One that came with Texivora before is only for where it is.
            offeredToAll: allowed === null && row.workspaceId !== null,
            /** What its owner edits it from: the plugin itself, and its projects. */
            editable:
              owned && row.workspaceId
                ? { definition: JSON.stringify(plugin), projects: allowed }
                : undefined,
          };
        }),
      ),
    );
  });

  return {
    changePlugin,
    deletePlugin,
    listReady,
    removeFiles,
    requirePlugin,
    scope,
  };
});

export class WorkspacePlugins extends Context.Service<WorkspacePlugins>()(
  '@texivora/backend/WorkspacePlugins',
  { make: makeWorkspacePlugins },
) {
  static layer = Layer.effect(WorkspacePlugins, WorkspacePlugins.make);
}
