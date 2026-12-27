import type { Database as DatabaseClient } from '@texivora/database';
import {
  auditEvents,
  pluginInstallations,
  applications as projects,
  workspacePlugins,
} from '@texivora/database/schema';
import { maximumWorkspaceIcons, readUsableIcons } from '@texivora/icons';
import {
  AccessDeniedError,
  type IconDrawing,
  iconDrawing,
  iconName,
  WorkspacePluginError,
} from '@texivora/kernel';
import {
  type AboutSection,
  type Plugin,
  pluginSchema,
} from '@texivora/plugin-sdk';
import { and, eq, lt, ne, or, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { packFile, packIndex, packKey, readPackFile } from './icons';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';
import { Storage } from './storage';

/** How many plugins of its own a workspace has. */
const maximumPlugins = 50;
/** How many icons are stored together, so a few can be read without the rest. */
export const iconsPerFile = 200;
/** A plugin that is still being added after this long was given up. */
const abandonedAfter = 24 * 60 * 60 * 1000;

type Row = typeof workspacePlugins.$inferSelect;

const drawnIcons = z.record(iconName, iconDrawing);
/** An address that people can open to read more. */
const reference = z.url({ protocol: /^https$/ }).max(500);

/** A pack of icons that someone brings, before its icons are stored. */
export const newPack = z.strictObject({
  name: z.string().trim().min(1).max(80),
  version: z.string().trim().min(1).max(40),
  /** Where it was copied from. One place is added only once. */
  origin: z
    .string()
    .regex(/^iconify:[a-z\d]+(?:-[a-z\d]+)*$/)
    .optional(),
  author: z.strictObject({
    name: z.string().trim().min(1).max(200),
    url: reference.optional(),
  }),
  license: z.strictObject({
    name: z.string().trim().min(1).max(100),
    url: reference,
  }),
  icons: z.number().int().min(1).max(maximumWorkspaceIcons),
  /** The icons its page shows. */
  samples: drawnIcons.refine((icons) => Object.keys(icons).length <= 12),
});

/** What the files of a pack hold together, once all of them are stored. */
export const packContents = z.strictObject({
  names: z.array(iconName).min(1).max(maximumWorkspaceIcons),
  aliases: z.record(iconName, iconName),
  /**
   * The text its icons have to come with wherever they are copied. For icons
   * that the owner brought, it follows who made them and under which license.
   */
  license: z.string().trim().max(100_000),
});

/** What the owner of a workspace can change about a plugin of theirs. */
export const pluginChanges = z.strictObject({
  name: newPack.shape.name,
  /** Left empty, it says how many icons it has and who made them. */
  description: z.string().trim().max(300),
  /** Who made it, for one the owner brought. An open pack keeps its own. */
  credits: z
    .strictObject({
      author: newPack.shape.author.shape.name,
      license: newPack.shape.license,
    })
    .optional(),
  /** The projects that can use it, or null for all of the workspace. */
  projects: z.array(z.uuid()).min(1).max(1000).nullable(),
});

/** Other icons for a pack, which take the place of all it has. */
export const iconChange = z.strictObject({
  /** The version they were changed from. */
  version: newPack.shape.version,
  icons: newPack.shape.icons,
  samples: newPack.shape.samples,
});

type NewPack = z.infer<typeof newPack>;

function describeIcons(icons: number, author: string | null) {
  const count = `${icons.toLocaleString('en-US')} ${icons === 1 ? 'icon' : 'icons'}`;

  return author ? `${count} by ${author}.` : `${count}.`;
}

/** What the page of a pack shows, with some of its icons. */
function aboutIcons(samples: readonly string[]): AboutSection[] {
  return [
    {
      type: 'gallery',
      title: 'Some of its icons',
      items: samples.map((icon) => ({ icon })),
    },
    {
      type: 'text',
      text: 'Once installed, find them with the Icon tool in the page editor.',
    },
  ];
}

/** The version after `version`, for a pack that gets other icons. */
function nextVersion(version: string) {
  const change = Number(/^1\.(\d+)\./.exec(version)?.[1] ?? 0);

  return `1.${change + 1}.0`;
}

/** The pack as a plugin, like the ones that come with Texivora. */
function definePack({ name, author, license, icons, samples }: NewPack) {
  return {
    type: 'assets',
    name,
    about: {
      description: describeIcons(icons, author.name),
      category: 'Icons',
      ...(author.url && {
        sources: { website: { label: 'Website', url: author.url } },
      }),
      sections: aboutIcons(Object.keys(samples)),
    },
    icons: { file: './icons.json', license },
  } satisfies Plugin<'assets'>;
}

/** A plugin's definition as it was stored. */
export function readDefinition(definition: string) {
  // The schema checks it, but its type does not say which kinds there are.
  return pluginSchema.parse(JSON.parse(definition)) as Plugin<'assets'>;
}

const projectIds = z.array(z.string()).nullable();

function readProjects(projects: string | null) {
  return projectIds.parse(projects && JSON.parse(projects));
}

/** Whether nothing about a plugin was changed since it was read. */
function isStill({ id, version, definition }: Row) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${id} AND status = 'ready' AND version = ${version} AND definition = ${definition})`;
}

/** Which of these icons, a JSON list, are shown where the pack is installed. */
function shownIcons(pluginId: string, icons: string) {
  const shown = sql`json_extract(node.value, '$.icon.pack') = ${pluginId} AND json_extract(node.value, '$.icon.name') IN (SELECT value FROM json_each(${icons}))`;

  return sql`SELECT applications.name AS project, json_extract(node.value, '$.icon.name') AS icon FROM plugin_installations JOIN applications ON applications.id = plugin_installations.application_id JOIN project_pages ON project_pages.application_id = applications.id JOIN page_revisions ON page_revisions.page_id = project_pages.id AND page_revisions.revision = project_pages.revision, json_each(page_revisions.document, '$.nodes') node WHERE plugin_installations.plugin_id = ${pluginId} AND project_pages.deleted_at IS NULL AND ${shown} UNION SELECT applications.name, json_extract(node.value, '$.icon.name') FROM plugin_installations JOIN applications ON applications.id = plugin_installations.application_id JOIN project_components ON project_components.application_id = applications.id JOIN component_revisions ON component_revisions.application_id = project_components.application_id AND component_revisions.revision = project_components.revision, json_each(component_revisions.document, '$.components') component, json_each(component.value, '$.design.nodes') node WHERE plugin_installations.plugin_id = ${pluginId} AND ${shown}`;
}

/** Whether this version of a plugin is there for a project, in a write batch. */
export function offersPlugin(
  { id, digest }: Pick<Row, 'id' | 'digest'>,
  projectId: string,
) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${id} AND digest = ${digest} AND status = 'ready' AND (projects IS NULL OR EXISTS (SELECT 1 FROM json_each(projects) WHERE value = ${projectId})))`;
}

/** Icons that were sent to be stored, once they are known to only draw. */
function checkDrawings(icons: Record<string, IconDrawing>) {
  const { pack, refused } = readUsableIcons({ icons });

  return refused.length > 0
    ? Effect.fail(new WorkspacePluginError({ reason: 'icons' }))
    : Effect.succeed(pack.icons);
}

/** What its owner wrote about a plugin, or nothing if that was left to us. */
function ownDescription(
  { author, icons }: Pick<Row, 'author' | 'icons'>,
  { about }: Plugin<'assets'>,
) {
  const description = about?.description ?? '';

  return description === describeIcons(icons, author) ? '' : description;
}

/** The keys of all files that a pack has in storage. */
function packKeys({ digest, icons }: { digest: string; icons: number }) {
  return [
    packKey(digest, 'index'),
    ...Array.from({ length: Math.ceil(icons / iconsPerFile) }, (_, file) =>
      packKey(digest, `icons-${file}`),
    ),
  ];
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

/**
 * The plugins a workspace adds for its own projects. For now each is a pack of
 * icons, which are sent in parts, so that no request has to check them all.
 */
const makeWorkspacePlugins = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const storage = yield* Storage;

  /** Who asks, for a project in a workspace they own. */
  const scope = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'manage');
    const { workspaceId } = project;

    return {
      workspaceId,
      actor,
      authorized: ownsWorkspace(actor.id, workspaceId),
      audit: (
        operation: `workspace_plugin.${'added' | 'changed' | 'deleted'}`,
      ) =>
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId,
          applicationId: projectId,
          operation,
          executionId: execution.id,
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

  /** Files that stay behind cost little, so this never fails what it is for. */
  function removeFiles(plugins: readonly { digest: string; icons: number }[]) {
    return Effect.forEach(plugins, (plugin) =>
      storage.remove(packKeys(plugin)),
    ).pipe(
      Effect.catch(() =>
        Effect.sync(() =>
          execution.logger.diagnostic('workspace_plugin.cleanup_failed'),
        ),
      ),
    );
  }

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

  /** Starts adding a pack of icons, whose files are sent after this. */
  const startPack = Effect.fnUntraced(function* (
    projectId: string,
    input: NewPack,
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

    return yield* insertAdding(
      sql`${authorized} AND (SELECT count(*) FROM workspace_plugins WHERE workspace_id = ${workspaceId} AND status = 'ready') < ${maximumPlugins}`,
      {
        workspaceId,
        actorId: actor.id,
        origin,
        version,
        author: pack.author.name,
        definition: JSON.stringify(pluginSchema.parse(definePack(pack))),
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
        version: nextVersion(plugin.version),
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
      files: Math.ceil(icons / iconsPerFile),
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
  const replaceIcons = Effect.fnUntraced(function* (
    {
      audit,
      authorized,
      workspaceId,
    }: Effect.Success<ReturnType<typeof scope>>,
    change: Row,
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
    const definition = readDefinition(plugin.definition);
    const { drawings, icons, version, digest } = change;

    if (version !== nextVersion(plugin.version)) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'changed' }),
      );
    }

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
            definition: JSON.stringify(
              pluginSchema.parse({
                ...definition,
                about: {
                  ...definition.about,
                  description:
                    ownDescription(plugin, definition) ||
                    describeIcons(icons, plugin.author),
                  sections: aboutIcons(Object.keys(JSON.parse(drawings))),
                },
              }),
            ),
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
    contents: z.infer<typeof packContents>,
  ) {
    const scoped = yield* scope(projectId);
    const { audit, authorized, workspaceId } = scoped;
    const adding = yield* requirePlugin(workspaceId, pluginId, 'adding');
    const { digest, icons, replaces, version } = adding;
    const files = packKeys({ digest, icons }).length - 1;
    const stored = yield* storage.count(packKey(digest, 'icons-').slice(0, -5));

    if (contents.names.length !== icons || stored !== files) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'incomplete' }),
      );
    }

    if (replaces) {
      return yield* replaceIcons(scoped, adding, replaces, contents.names);
    }

    yield* storage.put(
      packKey(digest, 'index'),
      new TextEncoder().encode(JSON.stringify({ iconsPerFile, ...contents })),
      'application/json',
    );
    yield* commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${pluginId} AND status = 'adding')`,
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
      ],
    );
  });

  /** Refuses when projects have it installed, other than the `allowed` ones. */
  const refuseUsed = Effect.fnUntraced(function* (
    pluginId: string,
    allowed: readonly string[] = [],
  ) {
    const used = yield* query(() =>
      db
        .select({ id: projects.id, name: projects.name })
        .from(pluginInstallations)
        .innerJoin(projects, eq(projects.id, pluginInstallations.applicationId))
        .where(eq(pluginInstallations.pluginId, pluginId)),
    );
    const refused = used.filter(({ id }) => !allowed.includes(id));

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
    const { name, description, credits } = changes;

    // Whoever made an open pack has to stay named the way they ask.
    if (credits && plugin.origin) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const definition = readDefinition(plugin.definition);
    const author = credits?.author ?? plugin.author;
    const changed = pluginSchema.parse({
      ...definition,
      name,
      about: {
        ...definition.about,
        description: description || describeIcons(plugin.icons, author),
      },
      icons: {
        ...definition.icons,
        ...(credits && { license: credits.license }),
      },
    });
    const allowed = changes.projects && JSON.stringify(changes.projects);
    const refuseLeftOut = changes.projects
      ? refuseUsed(pluginId, changes.projects)
      : Effect.void;

    yield* refuseLeftOut;
    yield* commit(
      sql`${authorized} AND ${isStill(plugin)} AND (${allowed} IS NULL OR (NOT EXISTS (SELECT 1 FROM json_each(${allowed}) WHERE value NOT IN (SELECT id FROM applications WHERE workspace_id = ${workspaceId})) AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE plugin_id = ${pluginId} AND application_id NOT IN (SELECT value FROM json_each(${allowed})))))`,
      [
        db
          .update(workspacePlugins)
          .set({
            author,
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
      sql`${authorized} AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE plugin_id = ${pluginId})`,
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

  /** The plugins a workspace has, and which of them a project can install. */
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
        })
        .from(workspacePlugins)
        .where(
          and(
            eq(workspacePlugins.workspaceId, workspaceId),
            eq(workspacePlugins.status, 'ready'),
          ),
        ),
    );

    return yield* Effect.forEach(rows, ({ row, owned }) =>
      parseInput(drawnIcons, JSON.parse(row.drawings)).pipe(
        Effect.map((drawings) => {
          const plugin = readDefinition(row.definition);
          const allowed = readProjects(row.projects);

          return {
            ...row,
            drawings,
            plugin,
            offered: allowed === null || allowed.includes(projectId),
            /** What its owner can change, as it is now. */
            editable: owned
              ? {
                  description: ownDescription(row, plugin),
                  credits: row.origin
                    ? null
                    : {
                        author: row.author ?? '',
                        license: plugin.icons!.license,
                      },
                  projects: allowed,
                }
              : undefined,
          };
        }),
      ),
    );
  });

  return {
    changePlugin,
    deletePlugin,
    finishPack,
    listReady,
    readIcons,
    startIconChange,
    startPack,
    storeIcons,
  };
});

export class WorkspacePlugins extends Context.Service<WorkspacePlugins>()(
  '@texivora/backend/WorkspacePlugins',
  { make: makeWorkspacePlugins },
) {
  static layer = Layer.effect(WorkspacePlugins, WorkspacePlugins.make);
}
