import {
  pluginInstallations,
  workspacePlugins,
  workspaces,
} from '@texivora/database/schema';
import {
  aboutIcons,
  countFiles,
  defineIconPack,
  type iconChange,
  type iconPackContents,
  iconsPerFile,
  type NewIconPack,
  packFile,
  packIndex,
  readUsableIcons,
} from '@texivora/icons-plugin';
import {
  AccessDeniedError,
  type IconDrawing,
  WorkspacePluginError,
} from '@texivora/kernel';
import { and, eq, gt, lt, or, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { coerce, inc } from 'semver';
import type { z } from 'zod';
import { installingPlugin } from './agent-access';
import { Database } from './database';
import { Execution } from './execution';
import { packKey, readPackFile } from './icons';
import { Storage } from './storage';
import {
  insertInstallation,
  isStill,
  readDefinition,
  type WorkspacePlugin,
  WorkspacePlugins,
} from './workspace-plugins';

/** How many plugins of its own a workspace has. */
const maximumPlugins = 50;
/** A plugin that is still being added after this long was given up. */
const abandonedAfter = 24 * 60 * 60 * 1000;
/** A copy in the background that takes longer than this was given up. */
const copyLasts = 10 * 60 * 1000;

/** An open pack that is being copied to a workspace right now. */
export function isCopying(workspaceId: string, origin: string) {
  return and(
    eq(workspacePlugins.workspaceId, workspaceId),
    eq(workspacePlugins.origin, origin),
    eq(workspacePlugins.status, 'adding'),
    gt(workspacePlugins.createdAt, new Date(Date.now() - copyLasts)),
  );
}

/** Which of these icons, a JSON list, are shown where the pack is installed. */
function shownIcons(pluginId: string, icons: string) {
  const shown = sql`json_extract(node.value, '$.icon.pack') = ${pluginId} AND json_extract(node.value, '$.icon.name') IN (SELECT value FROM json_each(${icons}))`;

  return sql`SELECT applications.name AS project, json_extract(node.value, '$.icon.name') AS icon FROM project_plugins JOIN applications ON applications.id = project_plugins.application_id JOIN project_pages ON project_pages.application_id = applications.id JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision, json_each(page_revisions.document, '$.nodes') node WHERE project_plugins.plugin_id = ${pluginId} AND project_pages.deleted_at IS NULL AND ${shown} UNION SELECT applications.name, json_extract(node.value, '$.icon.name') FROM project_plugins JOIN applications ON applications.id = project_plugins.application_id JOIN project_components ON project_components.application_id = applications.id JOIN component_revisions ON component_revisions.application_id = project_components.application_id AND component_revisions.revision = project_components.revision, json_each(component_revisions.document, '$.components') component, json_each(component.value, '$.design.nodes') node WHERE project_plugins.plugin_id = ${pluginId} AND ${shown}`;
}

/** Icons that were sent to be stored, once they are known to only draw. */
function checkDrawings(icons: Record<string, IconDrawing>) {
  const { pack, refused } = readUsableIcons({ icons });

  return refused.length > 0
    ? Effect.fail(new WorkspacePluginError({ reason: 'icons' }))
    : Effect.succeed(pack.icons);
}

/**
 * The version of a pack that gets other icons. Those that a page shows can't be
 * taken away, so it never breaks one.
 */
function versionAfter(version: string) {
  return inc(coerce(version) ?? '1.0.0', 'minor') ?? version;
}

/**
 * Keeps the packs of icons that a workspace adds. The icons are sent in parts,
 * so that no request has to check them all.
 */
const makeIconPacks = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { db, query, commit } = database;
  const storage = yield* Storage;
  const { removeFiles, requirePlugin, scope } = yield* WorkspacePlugins;

  /** A pack that the owner brought; an open one stays as it was published. */
  const requireOwnPack = Effect.fnUntraced(function* (
    workspaceId: string,
    pluginId: string,
  ) {
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'ready');

    return plugin.origin
      ? yield* Effect.fail(new AccessDeniedError(undefined))
      : plugin;
  });

  /** Records icons that are about to be sent, in place of an earlier try. */
  const insertAdding = Effect.fnUntraced(function* (
    guard: SQL,
    values: Omit<typeof workspacePlugins.$inferInsert, 'id' | 'digest'> & {
      workspaceId: string;
    },
    earlierTry: SQL | undefined,
  ) {
    const given = and(
      eq(workspacePlugins.workspaceId, values.workspaceId),
      eq(workspacePlugins.status, 'adding'),
      or(
        earlierTry,
        lt(workspacePlugins.createdAt, new Date(Date.now() - abandonedAfter)),
      ),
    );
    const replaced = yield* query(() =>
      db
        .select({
          digest: workspacePlugins.digest,
          icons: workspacePlugins.icons,
        })
        .from(workspacePlugins)
        .where(given),
    );
    const id = crypto.randomUUID();
    // Two random IDs name its files, which nothing else ever gets.
    const digest = `sha256:${id}${crypto.randomUUID()}`.replaceAll('-', '');

    yield* commit(guard, [
      db.delete(workspacePlugins).where(given),
      db.insert(workspacePlugins).values({ ...values, id, digest }),
    ]);
    yield* removeFiles(replaced);

    return { pluginId: id, iconsPerFile };
  });

  /**
   * Starts adding a pack of icons, whose files are sent after this. That starts
   * again, unless `keepsCopy` says to leave a copy that is under way alone.
   */
  const startPack = Effect.fnUntraced(function* (
    projectId: string,
    input: NewIconPack,
    keepsCopy = false,
  ) {
    const { actor, authorized, workspaceId } = yield* scope(projectId);
    const pack = {
      ...input,
      samples: yield* checkDrawings(input.samples),
    };
    const { origin = null, version, icons } = pack;
    const ready = yield* query(() =>
      db
        .select({ origin: workspacePlugins.origin })
        .from(workspacePlugins)
        .where(
          and(
            eq(workspacePlugins.workspaceId, workspaceId),
            eq(workspacePlugins.status, 'ready'),
          ),
        ),
    );

    if (origin && ready.some((item) => item.origin === origin)) {
      return yield* Effect.fail(new WorkspacePluginError({ reason: 'added' }));
    }

    if (ready.length >= maximumPlugins) {
      return yield* Effect.fail(new WorkspacePluginError({ reason: 'limit' }));
    }

    const [workspace] = yield* query(() =>
      db
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId)),
    );

    if (!workspace) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    // Open packs only need a plugin around them, which is ours.
    const madeBy = origin ? 'Texivora' : workspace.name;

    return yield* insertAdding(
      sql`${authorized} AND (SELECT count(*) FROM workspace_plugins WHERE workspace_id = ${workspaceId} AND status = 'ready') < ${maximumPlugins}${keepsCopy && origin ? sql` AND NOT EXISTS (SELECT 1 FROM ${workspacePlugins} WHERE ${isCopying(workspaceId, origin)})` : sql``}`,
      {
        workspaceId,
        actorId: actor.id,
        origin,
        version,
        definition: JSON.stringify(
          defineIconPack({
            ...pack,
            madeBy,
            samples: Object.keys(pack.samples),
          }),
        ),
        drawings: JSON.stringify(pack.samples),
        icons,
      },
      origin ? eq(workspacePlugins.origin, origin) : undefined,
    );
  });

  /**
   * Starts giving a pack that the owner brought other icons, which are all
   * sent again. The pack keeps the ones it has until they are stored.
   */
  const startIconChange = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    input: z.infer<typeof iconChange>,
  ) {
    const { actor, authorized, workspaceId } = yield* scope(projectId);
    const plugin = yield* requireOwnPack(workspaceId, pluginId);
    const samples = yield* checkDrawings(input.samples);

    if (input.version !== plugin.version) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'changed' }),
      );
    }

    return yield* insertAdding(
      sql`${authorized} AND ${isStill(plugin)}`,
      {
        workspaceId,
        actorId: actor.id,
        version: versionAfter(plugin.version),
        definition: plugin.definition,
        drawings: JSON.stringify(samples),
        icons: input.icons,
        replaces: pluginId,
      },
      eq(workspacePlugins.replaces, pluginId),
    );
  });

  /** One file of the icons of a pack the owner brought, to change them. */
  const readIcons = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    file: number,
  ) {
    const { workspaceId } = yield* scope(projectId);
    const { digest, icons, version } = yield* requireOwnPack(
      workspaceId,
      pluginId,
    );

    return {
      version,
      files: countFiles(icons),
      icons: yield* readPackFile(
        storage,
        packKey(digest, `icons-${file}`),
        packFile,
      ),
    };
  });

  /** Stores one file of the icons of a pack that is being added. */
  const storeIcons = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    { file, icons }: { file: number; icons: Record<string, IconDrawing> },
  ) {
    const { workspaceId } = yield* scope(projectId);
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'adding');
    const expected = Math.min(iconsPerFile, plugin.icons - file * iconsPerFile);

    if (Object.keys(icons).length !== expected) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'incomplete' }),
      );
    }

    yield* storage.put(
      packKey(plugin.digest, `icons-${file}`),
      new TextEncoder().encode(JSON.stringify(yield* checkDrawings(icons))),
      'application/json',
    );
  });

  /** Forgets a pack or a change whose icons will not all be sent. */
  const discardPack = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
  ) {
    const { audit, authorized, workspaceId } = yield* scope(projectId);
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'adding');

    // Refused when it was finished since, so that one stays whole.
    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${pluginId} AND status = 'adding')`,
      [
        db.delete(workspacePlugins).where(eq(workspacePlugins.id, pluginId)),
        audit('workspace_plugin.discarded'),
      ],
    );
    yield* removeFiles([plugin]);
  });

  /** Refuses to take away icons that a project's pages or components show. */
  const refuseShown = Effect.fnUntraced(function* (
    pluginId: string,
    removed: string,
  ) {
    const shown = yield* query(() =>
      db.all<{ project: string; icon: string }>(shownIcons(pluginId, removed)),
    );

    if (shown.length > 0) {
      return yield* Effect.fail(
        new WorkspacePluginError({
          reason: 'icons_used',
          icons: [...new Set(shown.map(({ icon }) => icon))],
          projects: [...new Set(shown.map(({ project }) => project))],
        }),
      );
    }
  });

  /** Gives a pack the icons that were stored, in every project that has it. */
  const storeChange = Effect.fnUntraced(function* (
    {
      audit,
      authorized,
      workspaceId,
    }: Effect.Success<ReturnType<typeof scope>>,
    change: WorkspacePlugin,
    pluginId: string,
    names: readonly string[],
  ) {
    const plugin = yield* requireOwnPack(workspaceId, pluginId);
    const { license, names: before } = yield* readPackFile(
      storage,
      packKey(plugin.digest, 'index'),
      packIndex,
    );
    const kept = new Set(names);
    const removed = JSON.stringify(before.filter((name) => !kept.has(name)));
    const { drawings, icons, version, digest } = change;

    if (version !== versionAfter(plugin.version)) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'changed' }),
      );
    }

    const changed = readDefinition(plugin.definition).edit({
      icons: { count: icons },
      about: { sections: aboutIcons(Object.keys(JSON.parse(drawings))) },
    });

    yield* refuseShown(pluginId, removed);
    yield* storage.put(
      packKey(digest, 'index'),
      new TextEncoder().encode(
        JSON.stringify({ iconsPerFile, names, aliases: {}, license }),
      ),
      'application/json',
    );
    yield* commit(
      sql`${authorized} AND ${isStill(plugin)} AND EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${change.id} AND status = 'adding') AND NOT EXISTS (${shownIcons(pluginId, removed)})`,
      [
        db
          .update(workspacePlugins)
          .set({
            version,
            digest,
            icons,
            drawings,
            definition: JSON.stringify(changed),
          })
          .where(eq(workspacePlugins.id, pluginId)),
        db
          .update(pluginInstallations)
          .set({ releaseVersion: version, artifactDigest: digest })
          .where(eq(pluginInstallations.pluginId, pluginId)),
        db.delete(workspacePlugins).where(eq(workspacePlugins.id, change.id)),
        audit('workspace_plugin.changed'),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // A page can have started to show one of them since the check above.
        () =>
          refuseShown(pluginId, removed).pipe(
            Effect.andThen(
              Effect.fail(new WorkspacePluginError({ reason: 'changed' })),
            ),
          ),
      ),
    );
    yield* removeFiles([plugin]);
  });

  /**
   * Makes a pack ready for every project of the workspace, once all of its
   * files are there, and installs it in the one it was added from. Icons that
   * were sent for a pack that is there already go to that one.
   */
  const finishPack = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    contents: z.infer<typeof iconPackContents>,
  ) {
    const scoped = yield* scope(projectId);
    const { audit, authorized, workspaceId } = scoped;
    const adding = yield* requirePlugin(workspaceId, pluginId, 'adding');
    const { digest, icons, replaces, version } = adding;
    const files = countFiles(icons);
    const stored = yield* storage.count(packKey(digest, 'icons-').slice(0, -5));

    if (contents.names.length !== icons || stored !== files) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'incomplete' }),
      );
    }

    if (replaces) {
      return yield* storeChange(scoped, adding, replaces, contents.names);
    }

    yield* storage.put(
      packKey(digest, 'index'),
      new TextEncoder().encode(JSON.stringify({ iconsPerFile, ...contents })),
      'application/json',
    );
    const installing = yield* installingPlugin(projectId, {
      id: pluginId,
      name: readDefinition(adding.definition).describe().name,
    }).pipe(
      Effect.provideService(Database, database),
      Effect.provideService(Execution, execution),
    );
    yield* commit(
      sql`${authorized} AND ${installing.allowed} AND EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${pluginId} AND status = 'adding')`,
      [
        db
          .update(workspacePlugins)
          .set({ status: 'ready' })
          .where(eq(workspacePlugins.id, pluginId)),
        insertInstallation(db, {
          applicationId: projectId,
          pluginId,
          releaseVersion: version,
          artifactDigest: digest,
        }),
        audit('workspace_plugin.added'),
        ...installing.statements,
      ],
    );
  });

  /**
   * Makes a copy of an open pack ready, once all of its files are there. How
   * many icons it has is only known now, because some can't be used.
   */
  const finishCopy = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    contents: z.infer<typeof iconPackContents>,
  ) {
    const { authorized, workspaceId } = yield* scope(projectId);
    const plugin = yield* requirePlugin(workspaceId, pluginId, 'adding');
    const count = contents.names.length;
    const definition = JSON.parse(plugin.definition);

    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${pluginId} AND status = 'adding')`,
      [
        db
          .update(workspacePlugins)
          .set({
            icons: count,
            definition: JSON.stringify({
              ...definition,
              icons: { ...definition.icons, count },
            }),
          })
          .where(eq(workspacePlugins.id, pluginId)),
      ],
    );
    yield* finishPack(projectId, pluginId, contents);
  });

  return {
    discardPack,
    finishCopy,
    finishPack,
    readIcons,
    startIconChange,
    startPack,
    storeIcons,
  };
});

export class IconPacks extends Context.Service<IconPacks>()(
  '@texivora/backend/IconPacks',
  { make: makeIconPacks },
) {
  static layer = Layer.effect(IconPacks, IconPacks.make);
}
