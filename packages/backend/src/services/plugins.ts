import {
  auditEvents,
  pluginInstallations,
  pluginInstalls,
  applications as projects,
  workspaces,
} from '@texivora/database/schema';
import { readIconPack } from '@texivora/icons';
import type { IconDrawing } from '@texivora/kernel';
import {
  AccessDeniedError,
  type PageDocument,
  PluginInUseError,
  pageIcons,
} from '@texivora/kernel';
import { describePlugin } from '@texivora/plugin-sdk';
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { type DatabaseError, StorageError } from '../errors';
import { type CatalogEntry, catalog } from '../plugins/catalog';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { packKey } from './icons';
import { hasProjectPermission } from './ownership';
import { PluginFiles } from './plugin-files';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import { Storage } from './storage';
import {
  insertInstallation,
  offersPlugin,
  WorkspacePlugins,
} from './workspace-plugins';

/** How many icons are stored together, so a few can be read without the rest. */
const iconsPerFile = 200;
/** An install that has not moved for this long has lost its Worker. */
const stalledAfter = 60 * 1000;
/** One that nothing goes on with by then has failed, and can be tried again. */
const lostAfter = 3 * 60 * 1000;
/** An install that keeps stalling is given up after this long. */
const abandonedAfter = 15 * 60 * 1000;

/** An install as people see it: one nothing goes on with has failed. */
function currentInstall<
  Install extends Pick<
    typeof pluginInstalls.$inferSelect,
    'status' | 'updatedAt'
  >,
>({ updatedAt, ...install }: Install) {
  const lost =
    install.status === 'running' && updatedAt < Date.now() - lostAfter;

  return { ...install, status: lost ? ('failed' as const) : install.status };
}

async function fingerprint(bytes: Uint8Array<ArrayBuffer>) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

/** Whether a saved page or component of a project shows a pack's icons now. */
function packInUse(projectId: string, pluginId: string) {
  return sql`(EXISTS (SELECT 1 FROM project_pages JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision, json_each(page_revisions.document, '$.nodes') node WHERE project_pages.application_id = ${projectId} AND project_pages.deleted_at IS NULL AND json_extract(node.value, '$.icon.pack') = ${pluginId}) OR EXISTS (SELECT 1 FROM project_components JOIN component_revisions ON component_revisions.application_id = project_components.application_id AND component_revisions.revision = project_components.revision, json_each(component_revisions.document, '$.components') component, json_each(component.value, '$.design.nodes') node WHERE project_components.application_id = ${projectId} AND json_extract(node.value, '$.icon.pack') = ${pluginId}))`;
}

const makePlugins = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const files = yield* PluginFiles;
  const storage = yield* Storage;
  const workspacePlugins = yield* WorkspacePlugins;
  const { db } = database;

  // Of the plugins offered here; others, such as Notes, are not managed here.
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
              [...catalog, ...offered].map(({ id }) => id),
            ),
          ),
        ),
    );
  });

  /**
   * Checks a pack's icons and keeps them and their license under the fingerprint of what was
   * checked, so an installed version stays the same whatever the catalog
   * offers later. Projects with the same version share the files.
   */
  const keepIcons = Effect.fnUntraced(function* (
    entry: CatalogEntry,
    progress: (
      completed: number,
      total: number,
    ) => Effect.Effect<unknown, DatabaseError>,
  ) {
    const [input, license] = yield* Effect.all(
      [files.read(entry.file), files.read(entry.licenseFile)],
      { concurrency: 2 },
    );
    const pack = yield* Effect.try({
      try: () => readIconPack(JSON.parse(input)),
      catch: (cause) => new StorageError(undefined, { cause }),
    });
    const encoder = new TextEncoder();
    const digest = yield* Effect.promise(() =>
      fingerprint(encoder.encode(JSON.stringify({ ...pack, license }))),
    );
    const icons = Object.entries(pack.icons);
    const fileCount = Math.ceil(icons.length / iconsPerFile);
    // The index counts too, as the last file.
    const total = fileCount + 1;
    let stored = 0;

    function put(name: string, content: unknown) {
      return storage.put(
        packKey(digest, name),
        encoder.encode(JSON.stringify(content)),
        'application/json',
      );
    }

    // The index is written last, so having it means having every icon.
    if (!(yield* storage.exists(packKey(digest, 'index')))) {
      yield* progress(0, total);
      yield* Effect.forEach(
        Array.from({ length: fileCount }, (_, file) => file),
        (file) =>
          put(
            `icons-${file}`,
            Object.fromEntries(
              icons.slice(file * iconsPerFile, (file + 1) * iconsPerFile),
            ),
          ).pipe(
            Effect.andThen(
              Effect.suspend(() => {
                stored += 1;

                return progress(stored, total);
              }),
            ),
          ),
        { concurrency: 4 },
      );
      yield* put('index', {
        iconsPerFile,
        names: icons.map(([name]) => name),
        aliases: pack.aliases,
        license,
      });
    }

    yield* progress(total, total);

    return `sha256:${digest}`;
  });

  /** A plugin is still listed when what it shows of itself can't be read. */
  const previewDrawings = Effect.fnUntraced(
    function* ({ previewFile }: CatalogEntry) {
      const file = yield* files.read(previewFile);

      return yield* Effect.try(() => readIconPack(JSON.parse(file)).icons);
    },
    Effect.catch(() => Effect.succeed<Record<string, IconDrawing>>({})),
  );

  /** What can be installed, and what the project has. */
  const listPlugins = Effect.fnUntraced(function* (projectId: string) {
    const { workspaceId } = yield* applications.requireApplication(
      projectId,
      'read',
    );
    const own = yield* workspacePlugins.listReady(workspaceId, projectId);
    // First, so that one completed by now has its installation below.
    const installs = yield* database.query(() =>
      db
        .select({
          id: pluginInstalls.id,
          pluginId: pluginInstalls.pluginId,
          status: pluginInstalls.status,
          completed: pluginInstalls.completed,
          total: pluginInstalls.total,
          updatedAt: pluginInstalls.updatedAt,
        })
        .from(pluginInstalls)
        .where(eq(pluginInstalls.projectId, projectId)),
    );
    const installed = yield* installations(projectId, own);

    const drawings = yield* Effect.forEach(catalog, previewDrawings, {
      concurrency: 'unbounded',
    });

    const included = catalog.map(
      (
        { id, version, origin, plugin, licenseFile, iconFile, sourceIconFiles },
        index,
      ) => {
        const install = installs.find((item) => item.pluginId === id);
        const installation = installed.find((item) => item.pluginId === id);

        return {
          ...describePlugin(plugin, {
            licenseUrl: licenseFile,
            ...(iconFile && { iconUrl: iconFile }),
            sourceIconUrls: sourceIconFiles,
          }),
          id,
          version,
          /** Where its content comes from, if it was copied from somewhere. */
          origin: origin as string | null,
          /** Whether this project can install it. */
          offered: true,
          /** What the person can change about it, for one they own. */
          editable: undefined as (typeof own)[number]['editable'],
          /** The icons its description names, by their name. */
          drawings: drawings[index] ?? {},
          installation: installation && {
            id: installation.id,
            version: installation.version,
          },
          /** The install under way, or how the last one ended. */
          install: install && currentInstall(install),
        };
      },
    );

    return [
      ...included,
      ...own
        // Only its owner hears of one that is for other projects.
        .filter(({ offered, editable }) => offered || editable)
        .map((item) => {
          const { id, version, origin, offered, editable, drawings } = item;
          const installation = installed.find(
            ({ pluginId }) => pluginId === id,
          );

          return {
            ...describePlugin(item.plugin),
            id,
            version,
            origin,
            offered,
            editable,
            drawings,
            installation: installation && {
              id: installation.id,
              version: installation.version,
            },
            // Its files are there already, so installing one takes no time.
            install: undefined,
          };
        }),
    ];
  });

  /** Does the work of an install, and records how it ends. */
  const runInstall = Effect.fnUntraced(function* (
    install: typeof pluginInstalls.$inferSelect,
  ) {
    const { actorId, id, pluginId, projectId, version } = install;

    function change(values: Partial<typeof pluginInstalls.$inferInsert>) {
      return db
        .update(pluginInstalls)
        .set({ ...values, updatedAt: Date.now() })
        .where(
          and(eq(pluginInstalls.id, id), eq(pluginInstalls.status, 'running')),
        );
    }

    const finish = Effect.gen(function* () {
      // A later version is not the one that was chosen.
      const entry = catalog.find(
        (item) => item.id === pluginId && item.version === version,
      );

      if (!entry) {
        return yield* Effect.fail(new AccessDeniedError(undefined));
      }

      const artifactDigest = yield* keepIcons(entry, (completed, total) =>
        database.query(() => change({ completed, total })),
      );
      const [project] = yield* database.query(() =>
        db
          .select({ workspaceId: projects.workspaceId })
          .from(projects)
          .where(eq(projects.id, projectId)),
      );

      if (!project) {
        return yield* Effect.fail(new AccessDeniedError(undefined));
      }

      // Whoever started it can have lost access since.
      yield* database.commit(
        sql`${hasProjectPermission(actorId, projectId, 'design')} AND EXISTS (SELECT 1 FROM plugin_installs WHERE id = ${id} AND status = 'running') AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND plugin_id = ${pluginId})`,
        [
          insertInstallation(db, {
            applicationId: projectId,
            pluginId,
            releaseVersion: entry.version,
            artifactDigest,
          }),
          change({ status: 'completed' }),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'plugin.installed',
            executionId: execution.id,
          }),
        ],
      );
    });

    yield* finish.pipe(
      Effect.catch(() => {
        execution.logger.diagnostic('plugin.install_failed', 'error');

        // Leaves an install that another run finished as it is.
        return database.query(() => change({ status: 'failed' }));
      }),
    );
  });

  /** Installs a plugin that the project's workspace added. */
  const installOwn = Effect.fnUntraced(function* (
    projectId: string,
    workspaceId: string,
    pluginId: string,
  ) {
    const actor = yield* Actor;
    const own = yield* workspacePlugins.listReady(workspaceId, projectId);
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

    yield* database.commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND ${offersPlugin(pluginId, projectId)} AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND plugin_id = ${pluginId})`,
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
        }),
      ],
    );
  });

  /**
   * Starts installing the version the catalog has now, which goes on after
   * the response. Installing a plugin the project already has, or is
   * installing, changes nothing.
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
    const entry = catalog.find((item) => item.id === pluginId);

    if (!entry) {
      return yield* installOwn(projectId, workspaceId, pluginId);
    }

    const id = crypto.randomUUID();
    const now = Date.now();
    const started = yield* database
      .commit(
        sql`${hasProjectPermission(actor.id, projectId, 'design')} AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND plugin_id = ${pluginId}) AND NOT EXISTS (SELECT 1 FROM plugin_installs WHERE project_id = ${projectId} AND plugin_id = ${pluginId} AND status = 'running' AND updated_at >= ${now - lostAfter})`,
        [
          db
            .delete(pluginInstalls)
            .where(
              and(
                eq(pluginInstalls.projectId, projectId),
                eq(pluginInstalls.pluginId, pluginId),
              ),
            ),
          db.insert(pluginInstalls).values({
            id,
            actorId: actor.id,
            projectId,
            pluginId,
            version: entry.version,
            createdAt: now,
            updatedAt: now,
          }),
        ],
      )
      .pipe(
        Effect.as(true),
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Permission was checked above, so the project has it or is on it.
          () => Effect.succeed(false),
        ),
      );

    if (!started) {
      return;
    }

    const [install] = yield* database.query(() =>
      db.select().from(pluginInstalls).where(eq(pluginInstalls.id, id)),
    );

    if (!install) {
      return;
    }

    const work = Effect.runPromise(runInstall(install)).catch(() =>
      execution.logger.diagnostic('plugin.install_failed', 'error'),
    );

    if (execution.waitUntil) {
      execution.waitUntil(work);

      return;
    }

    yield* Effect.promise(() => work);
  });

  /**
   * Goes on with installs whose Worker stopped before they were done, and
   * gives up the ones that keep stopping. Files stored before stay.
   */
  const resumeInstalls = Effect.fnUntraced(function* () {
    const now = Date.now();
    const stalled = and(
      eq(pluginInstalls.status, 'running'),
      lt(pluginInstalls.updatedAt, now - stalledAfter),
    );

    yield* database.query(() =>
      db
        .update(pluginInstalls)
        .set({ status: 'failed', updatedAt: now })
        .where(
          and(
            eq(pluginInstalls.status, 'running'),
            // One shown as failed stays that way: it may be dismissed by now.
            or(
              lt(pluginInstalls.updatedAt, now - lostAfter),
              lt(pluginInstalls.createdAt, now - abandonedAfter),
            ),
          ),
        ),
    );

    const waiting = yield* database.query(() =>
      db
        .select({ id: pluginInstalls.id })
        .from(pluginInstalls)
        .where(stalled)
        .orderBy(asc(pluginInstalls.updatedAt))
        .limit(3),
    );

    for (const { id } of waiting) {
      // Only one run takes it, as each finds it stalled no longer.
      const [install] = yield* database.query(() =>
        db
          .update(pluginInstalls)
          .set({ updatedAt: Date.now() })
          .where(and(eq(pluginInstalls.id, id), stalled))
          .returning(),
      );

      if (install) {
        yield* runInstall(install);
      }
    }
  });

  /** The installs someone started and has not dismissed, newest first. */
  const listInstalls = Effect.fnUntraced(function* () {
    const actor = yield* Actor;
    const installs = yield* database.query(() =>
      db
        .select({
          id: pluginInstalls.id,
          workspaceId: projects.workspaceId,
          workspace: workspaces.name,
          projectId: pluginInstalls.projectId,
          project: projects.name,
          pluginId: pluginInstalls.pluginId,
          status: pluginInstalls.status,
          completed: pluginInstalls.completed,
          total: pluginInstalls.total,
          createdAt: pluginInstalls.createdAt,
          updatedAt: pluginInstalls.updatedAt,
        })
        .from(pluginInstalls)
        .innerJoin(projects, eq(projects.id, pluginInstalls.projectId))
        .innerJoin(workspaces, eq(workspaces.id, projects.workspaceId))
        .where(
          and(
            eq(pluginInstalls.actorId, actor.id),
            isNull(pluginInstalls.dismissedAt),
            hasProjectPermission(
              actor.id,
              sql`plugin_installs.project_id`,
              'design',
            ),
          ),
        )
        .orderBy(desc(pluginInstalls.createdAt))
        .limit(50),
    );

    return installs.map((install) => ({
      ...currentInstall(install),
      plugin:
        catalog.find((entry) => entry.id === install.pluginId)?.plugin.name ??
        'Plugin',
    }));
  });

  /** Takes a finished install out of the notifications of who started it. */
  const dismissInstall = Effect.fnUntraced(function* (id: string) {
    const actor = yield* Actor;

    yield* database.query(() =>
      db
        .update(pluginInstalls)
        .set({ dismissedAt: Date.now() })
        .where(
          and(
            eq(pluginInstalls.id, id),
            eq(pluginInstalls.actorId, actor.id),
            or(
              ne(pluginInstalls.status, 'running'),
              lt(pluginInstalls.updatedAt, Date.now() - lostAfter),
            ),
          ),
        ),
    );
  });

  /** The saved pages and components with icons of a pack in their own design. */
  const usesOf = Effect.fnUntraced(
    function* (projectId: string, pluginId: string) {
      function shows(document: PageDocument) {
        return pageIcons(document).some((icon) => icon.pack === pluginId);
      }

      const pages = yield* savedPages(projectId, mentions(pluginId));
      const saved = yield* savedComponents(projectId);

      return {
        pages: pageNames(pages.filter(({ document }) => shows(document))),
        components: saved.components.components
          .filter(({ design }) => shows(design))
          .map(({ name }) => name),
      };
    },
    Effect.provideService(Database, database),
  );

  /**
   * Removes a plugin from the project, unless its icons are still used. Its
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
      yield* workspacePlugins.listReady(project.workspaceId, projectId),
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
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND EXISTS (SELECT 1 FROM plugin_installations WHERE application_id = ${projectId} AND id = ${installationId}) AND NOT ${packInUse(projectId, pluginId)}`,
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

  return {
    dismissInstall,
    installPlugin,
    listInstalls,
    listPlugins,
    removePlugin,
    resumeInstalls,
  };
});

export class Plugins extends Context.Service<Plugins>()(
  '@texivora/backend/Plugins',
  { make: makePlugins },
) {
  static layer = Layer.effect(Plugins, Plugins.make);
}
