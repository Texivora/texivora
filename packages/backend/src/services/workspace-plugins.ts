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
import { type Plugin, pluginSchema } from '@texivora/plugin-sdk';
import { and, eq, lt, ne, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { packKey } from './icons';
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

type NewPack = z.infer<typeof newPack>;

function describeIcons(icons: number, author: string | null) {
  const count = `${icons.toLocaleString('en-US')} ${icons === 1 ? 'icon' : 'icons'}`;

  return author ? `${count} by ${author}.` : `${count}.`;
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
      sections: [
        {
          type: 'gallery',
          title: 'Some of its icons',
          items: Object.keys(samples).map((icon) => ({ icon })),
        },
        {
          type: 'text',
          text: 'Once installed, find them with the Icon tool in the page editor.',
        },
      ],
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

/** Whether a plugin is there for a project, within a write batch. */
export function offersPlugin(pluginId: string, projectId: string) {
  return sql`EXISTS (SELECT 1 FROM workspace_plugins WHERE id = ${pluginId} AND status = 'ready' AND (projects IS NULL OR EXISTS (SELECT 1 FROM json_each(projects) WHERE value = ${projectId})))`;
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
    const given = yield* query(() =>
      db
        .select({
          id: workspacePlugins.id,
          origin: workspacePlugins.origin,
          status: workspacePlugins.status,
          digest: workspacePlugins.digest,
          icons: workspacePlugins.icons,
          createdAt: workspacePlugins.createdAt,
        })
        .from(workspacePlugins)
        .where(eq(workspacePlugins.workspaceId, workspaceId)),
    );
    const abandoned = new Date(Date.now() - abandonedAfter);
    const [ready, adding] = [
      given.filter(({ status }) => status === 'ready'),
      given.filter(
        (item) =>
          item.status === 'adding' &&
          ((origin && item.origin === origin) || item.createdAt < abandoned),
      ),
    ];

    if (origin && ready.some((item) => item.origin === origin)) {
      return yield* Effect.fail(new WorkspacePluginError({ reason: 'added' }));
    }

    if (ready.length >= maximumPlugins) {
      return yield* Effect.fail(new WorkspacePluginError({ reason: 'limit' }));
    }

    const id = crypto.randomUUID();
    // Two random IDs name its files, which nothing else ever gets.
    const digest = `sha256:${id}${crypto.randomUUID()}`.replaceAll('-', '');

    yield* commit(
      sql`${authorized} AND (SELECT count(*) FROM workspace_plugins WHERE workspace_id = ${workspaceId} AND status = 'ready') < ${maximumPlugins}`,
      [
        // One that was not finished makes room for the next try.
        db
          .delete(workspacePlugins)
          .where(
            and(
              eq(workspacePlugins.workspaceId, workspaceId),
              eq(workspacePlugins.status, 'adding'),
              or(
                origin ? eq(workspacePlugins.origin, origin) : undefined,
                lt(workspacePlugins.createdAt, abandoned),
              ),
            ),
          ),
        db.insert(workspacePlugins).values({
          id,
          workspaceId,
          actorId: actor.id,
          origin,
          version,
          author: pack.author.name,
          definition: JSON.stringify(pluginSchema.parse(definePack(pack))),
          drawings: JSON.stringify(pack.samples),
          digest,
          icons,
        }),
      ],
    );
    yield* removeFiles(adding);

    return { pluginId: id, iconsPerFile };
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

  /**
   * Makes a pack ready for every project of the workspace, once all of its
   * files are there, and installs it in the one it was added from.
   */
  const finishPack = Effect.fnUntraced(function* (
    projectId: string,
    pluginId: string,
    contents: z.infer<typeof packContents>,
  ) {
    const { audit, authorized, workspaceId } = yield* scope(projectId);
    const { digest, icons, version } = yield* requirePlugin(
      workspaceId,
      pluginId,
      'adding',
    );
    const files = packKeys({ digest, icons }).length - 1;
    const stored = yield* storage.count(packKey(digest, 'icons-').slice(0, -5));

    if (contents.names.length !== icons || stored !== files) {
      return yield* Effect.fail(
        new WorkspacePluginError({ reason: 'incomplete' }),
      );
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
      sql`${authorized} AND (${allowed} IS NULL OR (NOT EXISTS (SELECT 1 FROM json_each(${allowed}) WHERE value NOT IN (SELECT id FROM applications WHERE workspace_id = ${workspaceId})) AND NOT EXISTS (SELECT 1 FROM plugin_installations WHERE plugin_id = ${pluginId} AND application_id NOT IN (SELECT value FROM json_each(${allowed})))))`,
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
