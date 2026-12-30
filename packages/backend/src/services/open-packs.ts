import { workspacePlugins } from '@texivora/database/schema';
import {
  findOpenPacks,
  iconsPerRequest,
  openPackParts,
  type PackSearch,
} from '@texivora/icons-plugin/open-packs';
import {
  AccessDeniedError,
  AgentAccessError,
  WorkspacePluginError,
} from '@texivora/kernel';
import { matchesSearch } from '@texivora/plugin-sdk';
import { and, eq, or } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { ConfigurationError } from '../errors';
import { Actor } from './actor';
import { readAgentAccess } from './agent-access';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { IconPacks, isCopying } from './icon-packs';
import { Plugins } from './plugins';

/** What a copy of an open pack is for. */
export type PackCopy = {
  projectId: string;
  pluginId: string;
  /** Who asked for it. The copy runs as them. */
  actorId: string;
  /** The agent that asked in their name. */
  agentId?: string | undefined;
};

export type PackWorkflow = Pick<Workflow<PackCopy>, 'create'>;

/** How often, and how long apart in milliseconds, a copy is looked at. */
const looks = 10;
const lookEvery = 2000;
/**
 * The icons that a copy can have. It may make 50 requests on Cloudflare's free
 * plan: 45 of them read icons, and the others the names, license and version.
 */
const maximumIcons = 45 * iconsPerRequest;

function unreachable() {
  return new WorkspacePluginError({ reason: 'unreachable' });
}

/**
 * Finds and adds plugins without a browser, which is how agents do it. An open
 * pack is copied in the background, because one request can't read all of it.
 */
function makeOpenPacks(workflow?: PackWorkflow) {
  return Effect.gen(function* () {
    const database = yield* Database;
    const { db, query } = database;
    const applications = yield* Applications;
    const execution = yield* Execution;
    const iconPacks = yield* IconPacks;
    const plugins = yield* Plugins;

    /** What the project can have: first what its workspace has, then others. */
    const find = Effect.fnUntraced(function* (
      projectId: string,
      wanted: PackSearch,
    ) {
      const listed = yield* plugins.listPlugins(projectId);
      const isOwner = yield* applications
        .requireApplication(projectId, 'workspace.manageProject')
        .pipe(
          Effect.as(true),
          Effect.catchIf(
            (error) => error instanceof AccessDeniedError,
            () => Effect.succeed(false),
          ),
        );
      const packs = yield* Effect.tryPromise({
        try: () => findOpenPacks(wanted),
        catch: unreachable,
      });
      const own = listed.flatMap(({ id, name, origin, offered, ...plugin }) => {
        const pack = packs.find((item) => item.origin === origin);

        // Which icons a pack has is only known of open ones.
        const isFound =
          pack !== undefined ||
          (!wanted.icon &&
            matchesSearch({ name, ...plugin }, wanted.search ?? ''));

        // Its owner also hears of one that this project can't install.
        if (!offered || !isFound) {
          return [];
        }

        return [
          {
            id,
            name,
            description: plugin.description,
            matches: pack?.matches ?? [],
            elementActions: plugin.elementActions,
            installed: plugin.installation !== undefined,
          },
        ];
      });
      // Only what they can add: the workspace's owner decides what it has.
      const others = (isOwner ? packs : [])
        .filter(
          ({ origin, icons }) =>
            icons <= maximumIcons &&
            !listed.some((item) => item.origin === origin),
        )
        .map(({ origin, name, icons, author, license, matches }) => ({
          id: origin,
          name,
          description: `${icons.toLocaleString('en-US')} icons by ${author.name}. License: ${license.name}.`,
          matches,
          elementActions: [],
          installed: false,
        }));

      return [...own, ...others];
    });

    /** Waits a while for a pack that is being copied. */
    const follow = Effect.fnUntraced(function* (
      projectId: string,
      pluginId: string,
    ) {
      for (let look = 1; look <= looks; look += 1) {
        const [plugin] = yield* query(() =>
          db
            .select({ status: workspacePlugins.status })
            .from(workspacePlugins)
            .where(eq(workspacePlugins.id, pluginId)),
        );

        // A copy that fails takes back what it stored.
        if (!plugin) {
          return yield* Effect.fail(unreachable());
        }

        if (plugin.status === 'ready') {
          // It can have been copied for another project.
          yield* plugins.installPlugin(projectId, pluginId);

          return { pluginId, isInstalled: true };
        }

        if (look < looks) {
          yield* Effect.sleep(lookEvery);
        }
      }

      return { pluginId, isInstalled: false };
    });

    /** A copy of an open pack that is there, or on its way. */
    const findCopy = Effect.fnUntraced(function* (
      workspaceId: string,
      origin: string,
    ) {
      const [copy] = yield* query(() =>
        db
          .select({ id: workspacePlugins.id })
          .from(workspacePlugins)
          .where(
            or(
              isCopying(workspaceId, origin),
              and(
                eq(workspacePlugins.workspaceId, workspaceId),
                eq(workspacePlugins.origin, origin),
                eq(workspacePlugins.status, 'ready'),
              ),
            ),
          ),
      );

      return copy?.id;
    });

    /** Starts to copy an open pack to the project's workspace. */
    const startCopy = Effect.fnUntraced(function* (
      projectId: string,
      workspaceId: string,
      origin: string,
    ) {
      const { id: actorId } = yield* Actor;

      if (!workflow) {
        return yield* Effect.fail(new ConfigurationError(undefined));
      }

      const facts = yield* Effect.tryPromise({
        try: () => openPackParts(origin).readFacts(),
        catch: unreachable,
      });

      if (facts.icons > maximumIcons) {
        return yield* Effect.fail(new WorkspacePluginError({ reason: 'size' }));
      }

      const started = yield* iconPacks.startPack(projectId, facts, true).pipe(
        Effect.catch((error) =>
          Effect.gen(function* () {
            // Someone else can have started it while its facts were read.
            const id = yield* findCopy(workspaceId, origin);

            if (id) {
              return id;
            }

            return yield* Effect.fail(
              error instanceof AccessDeniedError
                ? new WorkspacePluginError({ reason: 'owner' })
                : error,
            );
          }),
        ),
      );

      if (typeof started === 'string') {
        return started;
      }

      const { pluginId } = started;

      yield* Effect.tryPromise({
        try: () =>
          workflow.create({
            id: pluginId,
            params: {
              projectId,
              pluginId,
              actorId,
              agentId: execution.agent?.id,
            },
          }),
        catch: unreachable,
      }).pipe(
        Effect.catch((error) =>
          iconPacks
            .discardPack(projectId, pluginId)
            .pipe(Effect.andThen(Effect.fail(error))),
        ),
      );

      return pluginId;
    });

    /**
     * Installs a plugin in the project: one that its workspace has, by its ID,
     * or an open pack by its origin. Says if a copy is not done yet, and asking
     * again then goes on waiting for it.
     */
    const add = Effect.fnUntraced(function* (
      projectId: string,
      pluginId: string,
    ) {
      const { workspaceId } = yield* applications.requireApplication(
        projectId,
        'workspace.installPlugins',
      );
      const plugin = (yield* plugins.listPlugins(projectId)).find(
        ({ id, origin }) => id === pluginId || origin === pluginId,
      );

      if (
        execution.agent &&
        !plugin?.installation &&
        (yield* readAgentAccess(projectId).pipe(
          Effect.provideService(Database, database),
        )) === 'draft'
      ) {
        return yield* Effect.fail(new AgentAccessError({ access: 'draft' }));
      }

      if (plugin || !pluginId.startsWith('iconify:')) {
        const id = plugin?.id ?? pluginId;

        yield* plugins.installPlugin(projectId, id);

        return { pluginId: id, isInstalled: true };
      }

      return yield* follow(
        projectId,
        (yield* findCopy(workspaceId, pluginId)) ??
          (yield* startCopy(projectId, workspaceId, pluginId)),
      );
    });

    return { add, find };
  });
}

export class OpenPacks extends Context.Service<
  OpenPacks,
  Effect.Success<ReturnType<typeof makeOpenPacks>>
>()('@texivora/backend/OpenPacks') {
  static layer(workflow?: PackWorkflow) {
    return Layer.effect(OpenPacks, makeOpenPacks(workflow));
  }
}
