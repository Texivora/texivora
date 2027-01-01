import {
  auditEvents,
  pluginInstallations,
  projectPlugins,
  applications as projects,
  workspaceInstallations,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  nodeActions,
  type PageDocument,
  PluginInUseError,
  pageIcons,
  WorkspacePluginError,
} from '@texivora/kernel';
import { and, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { installingPlugin } from './agent-access';
import { Applications } from './applications';
import { advanceRules, Checkpoint, decides } from './checkpoint';
import { Database } from './database';
import { elementActionsOf } from './element-actions';
import { Execution } from './execution';
import { includedPlugins, installedRelease } from './included-plugins';
import { IncludedServers } from './included-servers';
import { isInProject } from './ownership';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import {
  insertInstallation,
  offersPlugin,
  offersPluginToAll,
  WorkspacePlugins,
} from './workspace-plugins';

/**
 * Whether a saved page or component of a project uses a plugin now: an icon of
 * its pack, or one of its actions.
 */
function pluginInUse(projectId: string | SQL, pluginId: string) {
  function uses(document: string) {
    return sql`instr(${sql.raw(document)}, ${pluginId}) > 0 AND EXISTS (SELECT 1 FROM json_tree(${sql.raw(document)}) used WHERE used.key IN ('pack', 'plugin') AND used.atom = ${pluginId})`;
  }

  return sql`(EXISTS (SELECT 1 FROM project_pages JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision WHERE project_pages.application_id = ${projectId} AND project_pages.deleted_at IS NULL AND ${uses('page_revisions.document')}) OR EXISTS (SELECT 1 FROM project_components JOIN component_revisions ON component_revisions.application_id = project_components.application_id AND component_revisions.revision = project_components.revision WHERE project_components.application_id = ${projectId} AND ${uses('component_revisions.document')}))`;
}

const makePlugins = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const reads = Context.make(Database, database).pipe(
    Context.add(Checkpoint, checkpoint),
  );
  const applications = yield* Applications;
  const execution = yield* Execution;
  const workspacePlugins = yield* WorkspacePlugins;
  const servers = yield* IncludedServers;
  const { db } = database;

  // Of these plugins; others, such as Notes, are not managed here.
  const installations = Effect.fnUntraced(function* (
    projectId: string,
    offered: readonly { id: string }[],
  ) {
    return yield* database.query(() =>
      db
        .select({
          id: projectPlugins.id,
          pluginId: projectPlugins.pluginId,
          version: projectPlugins.releaseVersion,
          digest: projectPlugins.artifactDigest,
          forWorkspace: projectPlugins.forWorkspace,
        })
        .from(projectPlugins)
        .where(
          and(
            eq(projectPlugins.applicationId, projectId),
            inArray(
              projectPlugins.pluginId,
              offered.map(({ id }) => id),
            ),
          ),
        ),
    );
  });

  /**
   * The plugins there are for a project: those that come with Texivora, and
   * those its workspace has.
   */
  const listReady = Effect.fnUntraced(function* (
    workspaceId: string,
    projectId: string,
  ) {
    const own = yield* workspacePlugins.listReady(workspaceId, projectId);

    return [
      ...own.map((plugin) => ({
        ...plugin,
        isIncluded: false,
        elementActions: elementActionsOf(plugin.plugin),
      })),
      ...includedPlugins.map(({ icons, releases: _, ...plugin }) => ({
        ...plugin,
        isIncluded: true,
        origin: null,
        offered: true,
        offeredToAll: true,
        editable: undefined,
        drawings: icons,
      })),
    ];
  });

  /** What the project can install, and what it has. */
  const listPlugins = Effect.fnUntraced(function* (projectId: string) {
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'workspace.viewProject',
    );
    const listed = yield* listReady(workspaceId, projectId);
    const installed = yield* installations(projectId, listed);

    return (
      listed
        // Only its owner hears of one that is for other projects.
        .filter(({ offered, editable }) => offered || editable)
        .map(
          ({
            id,
            version,
            origin,
            offered,
            offeredToAll,
            editable,
            drawings,
            elementActions,
            isIncluded,
            plugin,
          }) => {
            const installation = installed.find(
              ({ pluginId }) => pluginId === id,
            );

            return {
              ...plugin.describe(),
              id,
              version,
              isIncluded,
              /** Where its content comes from, if it was copied from somewhere. */
              origin,
              /** Whether this project can install it. */
              offered,
              /** Whether its workspace can install it for every project. */
              offeredToAll,
              /** What the person edits it from, for one they own. */
              editable,
              /** Icons to show it with, by their name. */
              drawings,
              /** What elements of its pages can do with it. */
              elementActions:
                isIncluded && installation
                  ? (installedRelease(
                      id,
                      installation.version,
                      installation.digest,
                    )?.elementActions ?? [])
                  : elementActions,
              installation: installation && {
                id: installation.id,
                version: installation.version,
                /** Whether the workspace has it, for every project. */
                forWorkspace: installation.forWorkspace,
              },
            };
          },
        )
    );
  });

  /**
   * Installs a plugin that is there for the project. Its files are there
   * already, so this only adds a record. Installing one the project has
   * changes nothing.
   */
  const installPlugin = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    const actor = yield* Actor;
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'workspace.installPlugins',
    );
    const own = yield* listReady(workspaceId, projectId);
    const plugin = own.find(({ id, offered }) => id === pluginId && offered);

    if (!plugin) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    if (
      (yield* installations(projectId, [plugin])).some(
        (item) => item.pluginId === pluginId,
      )
    ) {
      return;
    }

    const installing = yield* installingPlugin(projectId, {
      id: pluginId,
      name: plugin.plugin.describe().name,
    }).pipe(
      Effect.provideService(Database, database),
      Effect.provideService(Execution, execution),
    );

    yield* database.commit(
      sql`${isInProject(actor.id, projectId)} AND ${installing.allowed} AND ${plugin.isIncluded ? sql`1` : offersPlugin(plugin, projectId)} AND NOT EXISTS (SELECT 1 FROM project_plugins WHERE application_id = ${projectId} AND plugin_id = ${pluginId})`,
      [
        insertInstallation(db, {
          applicationId: projectId,
          pluginId,
          releaseVersion: plugin.version,
          artifactDigest: plugin.digest,
        }),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId,
          applicationId: projectId,
          operation: 'plugin.installed',
          executionId: execution.id,
          agentId: execution.agent?.id,
        }),
        ...installing.statements,
      ],
    );
  });

  /**
   * Installs a plugin once for every project of the workspace, also those that
   * are made later. Projects that have it themselves keep that, for when the
   * workspace removes it again.
   */
  const installForWorkspace = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    const { audit, authorized, workspaceId } =
      yield* workspacePlugins.scope(projectId);
    const plugin = (yield* listReady(workspaceId, projectId)).find(
      ({ id, offeredToAll }) => id === pluginId && offeredToAll,
    );

    if (!plugin) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const installed = yield* installations(projectId, [plugin]);

    if (installed.some(({ forWorkspace }) => forWorkspace)) {
      return;
    }

    yield* database.commit(
      sql`${authorized} AND ${plugin.isIncluded ? sql`1` : offersPluginToAll(plugin)} AND NOT EXISTS (SELECT 1 FROM workspace_installations WHERE workspace_id = ${workspaceId} AND plugin_id = ${pluginId})`,
      [
        db.insert(workspaceInstallations).values({
          id: crypto.randomUUID(),
          workspaceId,
          pluginId,
          releaseVersion: plugin.version,
          artifactDigest: plugin.digest,
          decides: servers.some(
            (server) => server.id === pluginId && decides(server),
          ),
        }),
        advanceRules(database, workspaceId, pluginId),
        audit('workspace_plugin.installed'),
      ],
    );
  });

  /**
   * Removes a plugin from every project that does not have it itself, unless
   * one of them still uses it.
   */
  const removeFromWorkspace = Effect.fnUntraced(function* (
    projectId: string,
    { id, pluginId }: { id: string; pluginId: string },
  ) {
    const { audit, authorized, workspaceId } =
      yield* workspacePlugins.scope(projectId);
    const using = sql`SELECT applications.name AS name FROM applications WHERE applications.workspace_id = ${workspaceId} AND NOT EXISTS (SELECT 1 FROM plugin_installations own WHERE own.application_id = applications.id AND own.plugin_id = ${pluginId}) AND ${pluginInUse(sql`applications.id`, pluginId)}`;
    const refuseUsed = Effect.gen(function* () {
      const used = yield* database.query(() => db.all<{ name: string }>(using));

      if (used.length > 0) {
        return yield* Effect.fail(
          new WorkspacePluginError({
            reason: 'shown',
            projects: used.map(({ name }) => name),
          }),
        );
      }
    });

    yield* refuseUsed;
    yield* database
      .commit(
        sql`${authorized} AND EXISTS (SELECT 1 FROM workspace_installations WHERE id = ${id} AND workspace_id = ${workspaceId}) AND NOT EXISTS (${using})`,
        [
          // While it is still there to say that it decides.
          advanceRules(database, workspaceId, pluginId),
          db
            .delete(workspaceInstallations)
            .where(eq(workspaceInstallations.id, id)),
          audit('workspace_plugin.removed'),
        ],
      )
      .pipe(
        // A page saved since the check above can have started to use it.
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          (denied) => refuseUsed.pipe(Effect.andThen(Effect.fail(denied))),
        ),
      );

    return { removed: true };
  });

  /** The saved pages and components that use a plugin in their own design. */
  const usesOf = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    function uses(document: Pick<PageDocument, 'nodes'>) {
      return (
        pageIcons(document).some((icon) => icon.pack === pluginId) ||
        document.nodes
          .flatMap(nodeActions)
          .some(
            (action) => action.type === 'plugin' && action.plugin === pluginId,
          )
      );
    }

    const pages = yield* savedPages(projectId, mentions(pluginId));
    const saved = yield* savedComponents(projectId);

    return {
      pages: pageNames(pages.filter(({ document }) => uses(document))),
      components: saved.components.components
        .filter(({ design }) => uses(design))
        .map(({ name }) => name),
    };
  }, Effect.provide(reads));

  /**
   * Removes a plugin from the project, unless it is still used. Its
   * stored icons stay for other projects. One that the workspace installed
   * goes from all of them, which only its owner can do.
   */
  const removePlugin = Effect.fnUntraced(function* (
    projectId: string,
    installationId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.installPlugins',
    );
    const installed = yield* installations(
      projectId,
      yield* listReady(project.workspaceId, projectId),
    );
    const installation = installed.find((item) => item.id === installationId);

    if (!installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    if (installation.forWorkspace) {
      return yield* removeFromWorkspace(projectId, installation);
    }

    const { pluginId } = installation;
    const refuseUsed = Effect.gen(function* () {
      const uses = yield* usesOf(projectId, pluginId);

      if (uses.pages.length > 0 || uses.components.length > 0) {
        return yield* Effect.fail(new PluginInUseError(uses));
      }
    });

    yield* refuseUsed;
    const removal = database.commit(
      sql`${isInProject(actor.id, projectId)} AND EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND id = ${installationId}) AND NOT ${pluginInUse(projectId, pluginId)}`,
      [
        db
          .delete(pluginInstallations)
          .where(
            and(
              eq(pluginInstallations.applicationId, projectId),
              eq(pluginInstallations.id, installationId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'plugin.removed',
          executionId: execution.id,
          agentId: execution.agent?.id,
        }),
      ],
    );

    // A page saved since the check above can have started to use it.
    yield* removal.pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        (denied) => refuseUsed.pipe(Effect.andThen(Effect.fail(denied))),
      ),
    );

    return { removed: true };
  });

  return { installForWorkspace, installPlugin, listPlugins, removePlugin };
});

export class Plugins extends Context.Service<Plugins>()(
  '@texivora/backend/Plugins',
  { make: makePlugins },
) {
  static layer = Layer.effect(Plugins, Plugins.make);
}
