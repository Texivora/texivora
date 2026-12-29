import {
  auditEvents,
  pluginInstallations,
  applications as projects,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  nodeActions,
  type PageDocument,
  PluginInUseError,
  pageIcons,
} from '@texivora/kernel';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { installingPlugin } from './agent-access';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { includedPlugins, newestIncluded } from './included-plugins';
import { hasProjectPermission } from './ownership';
import { elementActionsOf } from './plugin-actions';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import {
  insertInstallation,
  offersPlugin,
  WorkspacePlugins,
} from './workspace-plugins';

/**
 * Whether a saved page or component of a project uses a plugin now: an icon of
 * its pack, or one of its actions.
 */
function pluginInUse(projectId: string, pluginId: string) {
  function uses(document: string) {
    return sql`instr(${sql.raw(document)}, ${pluginId}) > 0 AND EXISTS (SELECT 1 FROM json_tree(${sql.raw(document)}) used WHERE used.key IN ('pack', 'plugin') AND used.atom = ${pluginId})`;
  }

  return sql`(EXISTS (SELECT 1 FROM project_pages JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision WHERE project_pages.application_id = ${projectId} AND project_pages.deleted_at IS NULL AND ${uses('page_revisions.document')}) OR EXISTS (SELECT 1 FROM project_components JOIN component_revisions ON component_revisions.application_id = project_components.application_id AND component_revisions.revision = project_components.revision WHERE project_components.application_id = ${projectId} AND ${uses('component_revisions.document')}))`;
}

const makePlugins = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const workspacePlugins = yield* WorkspacePlugins;
  const { db } = database;

  // Of these plugins; others, such as Notes, are not managed here.
  const installations = Effect.fnUntraced(function* (
    projectId: string,
    offered: readonly { id: string }[],
  ) {
    return yield* database.query(() =>
      db
        .select({
          id: pluginInstallations.id,
          pluginId: pluginInstallations.pluginId,
          version: pluginInstallations.releaseVersion,
        })
        .from(pluginInstallations)
        .where(
          and(
            eq(pluginInstallations.applicationId, projectId),
            inArray(
              pluginInstallations.pluginId,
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
      ...newestIncluded.map(({ icons, ...plugin }) => ({
        ...plugin,
        isIncluded: true,
        digest: `texivora:${plugin.version}`,
        origin: null,
        offered: true,
        editable: undefined,
        drawings: icons,
        elementActions: elementActionsOf(plugin.plugin, icons),
      })),
    ];
  });

  /** What the project can install, and what it has. */
  const listPlugins = Effect.fnUntraced(function* (projectId: string) {
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'read',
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
            editable,
            drawings,
            elementActions,
            plugin,
          }) => {
            const installation = installed.find(
              ({ pluginId }) => pluginId === id,
            );
            const pinned = includedPlugins.find(
              (release) =>
                release.id === id && release.version === installation?.version,
            );

            return {
              ...plugin.describe(),
              id,
              version,
              /** Where its content comes from, if it was copied from somewhere. */
              origin,
              /** Whether this project can install it. */
              offered,
              /** What the person edits it from, for one they own. */
              editable,
              /** Icons to show it with, by their name. */
              drawings,
              /** What elements of its pages can do with it. */
              elementActions: pinned
                ? elementActionsOf(pinned.plugin, pinned.icons)
                : elementActions,
              installation: installation && {
                id: installation.id,
                version: installation.version,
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
      'design',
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
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND ${installing.allowed} AND ${plugin.isIncluded ? sql`1` : offersPlugin(plugin, projectId)} AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND plugin_id = ${pluginId})`,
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

  /** The saved pages and components that use a plugin in their own design. */
  const usesOf = Effect.fnUntraced(
    function* (projectId: string, pluginId: string) {
      function uses(document: Pick<PageDocument, 'nodes'>) {
        return (
          pageIcons(document).some((icon) => icon.pack === pluginId) ||
          document.nodes
            .flatMap(nodeActions)
            .some(
              (action) =>
                action.type === 'plugin' && action.plugin === pluginId,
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
    },
    Effect.provideService(Database, database),
  );

  /**
   * Removes a plugin from the project, unless it is still used. Its
   * stored icons stay for other projects.
   */
  const removePlugin = Effect.fnUntraced(function* (
    projectId: string,
    installationId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const installed = yield* installations(
      projectId,
      yield* listReady(project.workspaceId, projectId),
    );
    const installation = installed.find((item) => item.id === installationId);

    if (!installation) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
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
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND id = ${installationId}) AND NOT ${pluginInUse(projectId, pluginId)}`,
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

  return { installPlugin, listPlugins, removePlugin };
});

export class Plugins extends Context.Service<Plugins>()(
  '@texivora/backend/Plugins',
  { make: makePlugins },
) {
  static layer = Layer.effect(Plugins, Plugins.make);
}
