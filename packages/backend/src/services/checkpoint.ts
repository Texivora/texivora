import { type checkedPerson, core, projectAccess } from '@texivora/core-plugin';
import { decidesAccess } from '@texivora/core-plugin/features';
import {
  applicationGrants,
  applications,
  workspaceInstallations,
  workspaces,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  canDo,
  type NeededActions,
  ownerActions,
} from '@texivora/kernel';
import {
  contributionsTo,
  isSamePlugin,
  resolveCapability,
} from '@texivora/plugin-sdk';
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { storedRole } from './ownership';
import { pluginStorage } from './plugin-storage';

type Person = z.output<typeof checkedPerson>;
type ProjectAccess = z.output<typeof projectAccess>;

/** What someone can do in one project. */
type Access = {
  isOwner: boolean;
  /** By the names of the actions, such as `workspace.publishSite`. */
  can: (needed: NeededActions) => boolean;
  /** What they can't do to one thing, though they can to others. */
  limits: ProjectAccess['limits'];
  workspaceId: string;
  rulesRevision: number;
};

const answer = z.array(projectAccess);

/** Whether a plugin decides what people can do. */
export function decides({ plugin }: IncludedServer) {
  return decidesAccess(plugin);
}

/**
 * Marks that what people can do may have changed, or only if this plugin of the
 * workspace decides it. Writes that were checked before that then fail.
 */
export function advanceRules(
  { db }: Pick<Database['Service'], 'db'>,
  workspaceId: string,
  pluginId?: string,
) {
  return db
    .update(workspaces)
    .set({ rulesRevision: sql`${workspaces.rulesRevision} + 1` })
    .where(
      and(
        eq(workspaces.id, workspaceId),
        pluginId === undefined
          ? undefined
          : sql`EXISTS (SELECT 1 FROM workspace_installations WHERE workspace_id = ${workspaceId} AND plugin_id = ${pluginId} AND decides = 1)`,
      ),
    );
}

/** What all of them allow. Nothing is allowed when none says so. */
function allowedBy(answers: readonly ProjectAccess[][], projectId: string) {
  const decided = answers.map((projects) =>
    projects.find((project) => project.projectId === projectId),
  );

  function isAllowed(action: string) {
    return (
      decided.length > 0 &&
      !ownerActions.some((owners) => owners === action) &&
      decided.every(
        (access) =>
          access &&
          access.except.includes(action) !==
            (access.startsWith === 'everything'),
      )
    );
  }

  return (needed: NeededActions) => canDo(isAllowed, needed);
}

/**
 * Asks the plugins that decide what people can do, before everything they do.
 * It knows none of them, and not what a role means. The owner of a workspace
 * can do everything, and is never asked about.
 */
const makeCheckpoint = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const servers = yield* IncludedServers;
  const { db } = database;
  const deciding = servers.filter(decides);
  const builtIn = deciding.filter((server) => server.isBuiltIn);
  // One request asks once for each project.
  const known = new Map<string, Access>();

  /** What one plugin says about the projects of a workspace. */
  async function ask(
    { plugin, server, tables }: IncludedServer,
    scope: { workspaceId: string; installationId: string },
    person: Person,
  ) {
    const answers = await Promise.all(
      contributionsTo(plugin, core, 'checkpoint').map(async ({ value }) => {
        const { owner, name } = resolveCapability(plugin, value.decides);

        // It could name a query of another plugin, which has not said that it
        // decides.
        if (!isSamePlugin(owner, plugin)) {
          throw new Error('A plugin decides with a query of its own.');
        }

        return answer.parse(
          await server.execute(
            { kind: 'query', name, input: person },
            {
              context: {
                executionId: execution.id,
                actor: { id: person.id },
                scope,
              },
              // The core asks, and not the person.
              authorize: async () => true,
              storage: () =>
                pluginStorage(database, {
                  tables,
                  scope,
                  authorized: sql`0`,
                }),
            },
          ),
        );
      }),
    );

    return answers;
  }

  /** The projects that the person is in, or only one of them. */
  const read = Effect.fnUntraced(function* (projectId?: string) {
    const actor = yield* Actor;
    const inProjects = and(
      isNull(workspaces.deletedAt),
      or(eq(workspaces.ownerId, actor.id), isNotNull(applicationGrants.userId)),
      projectId === undefined ? undefined : eq(applications.id, projectId),
    );
    const ownGrant = and(
      eq(applicationGrants.applicationId, applications.id),
      eq(applicationGrants.userId, actor.id),
    );
    // Together, so that no rule changes between them.
    const [projects, installations] = yield* database.query(() =>
      db.batch([
        db
          .select({
            projectId: applications.id,
            // A batch gives rows by the names of their columns, so each differs.
            workspaceId: applications.workspaceId,
            ownerId: workspaces.ownerId,
            rulesRevision: workspaces.rulesRevision,
            role: storedRole(
              sql`${applicationGrants.role}`,
              sql`${applicationGrants.roleId}`,
            ).as('actor_role'),
          })
          .from(applications)
          .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
          .leftJoin(applicationGrants, ownGrant)
          .where(inProjects),
        // Only its owner can add or remove one of the workspace. One of a
        // project could be removed by those that it is there to stop.
        db
          .selectDistinct({
            id: workspaceInstallations.id,
            workspaceId: workspaceInstallations.workspaceId,
            pluginId: workspaceInstallations.pluginId,
          })
          .from(workspaceInstallations)
          .innerJoin(
            workspaces,
            eq(workspaces.id, workspaceInstallations.workspaceId),
          )
          .innerJoin(applications, eq(applications.workspaceId, workspaces.id))
          .innerJoin(applicationGrants, ownGrant)
          .where(
            and(
              inProjects,
              or(
                eq(workspaceInstallations.decides, true),
                inArray(
                  workspaceInstallations.pluginId,
                  deciding.map(({ id }) => id),
                ),
              ),
            ),
          ),
      ]),
    );
    const shared = projects.filter(({ ownerId }) => ownerId !== actor.id);
    const asked = yield* Effect.tryPromise({
      try: () =>
        Promise.all(
          [...new Set(shared.map(({ workspaceId }) => workspaceId))].map(
            async (workspaceId) => {
              const person: Person = {
                id: actor.id,
                grants: shared
                  .filter((project) => project.workspaceId === workspaceId)
                  .map(({ projectId, role }) => ({ projectId, role })),
              };
              const installed = installations.filter(
                (installation) => installation.workspaceId === workspaceId,
              );
              const answers = await Promise.all([
                ...builtIn.map((server) =>
                  ask(
                    server,
                    { workspaceId, installationId: server.id },
                    person,
                  ),
                ),
                ...installed.map(({ id, pluginId }) => {
                  const server = deciding.find(
                    (candidate) => candidate.id === pluginId,
                  );

                  // It decided before, and this version of the backend lacks
                  // it, so nothing is allowed.
                  return server
                    ? ask(server, { workspaceId, installationId: id }, person)
                    : [[]];
                }),
              ]);

              return [workspaceId, answers.flat()] as const;
            },
          ),
        ),
      catch: (cause) => new DatabaseError(undefined, { cause }),
    });
    const answers = new Map(asked);

    return new Map(
      projects.map(({ projectId, workspaceId, ownerId, rulesRevision }) => {
        const isOwner = ownerId === actor.id;
        const decided = answers.get(workspaceId) ?? [];
        const access: Access = {
          isOwner,
          can: isOwner ? () => true : allowedBy(decided, projectId),
          limits: isOwner
            ? []
            : decided
                .flat()
                .filter((project) => project.projectId === projectId)
                .flatMap(({ limits }) => limits),
          workspaceId,
          rulesRevision,
        };

        return [projectId, access] as const;
      }),
    );
  });

  /** What the person can do in one project, or nothing if they are not in it. */
  const accessTo = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const key = `${actor.id} ${projectId}`;
    const access =
      known.get(key) ?? (yield* read(projectId)).get(projectId) ?? null;

    if (access) {
      known.set(key, access);

      // Every write of this request then checks that no rule changed since.
      if (!access.isOwner) {
        database.expectRules(access.workspaceId, access.rulesRevision);
      }
    }

    return access;
  });

  const allows = Effect.fnUntraced(function* (
    projectId: string,
    needed: NeededActions,
  ) {
    const access = yield* accessTo(projectId);

    return access?.can(needed) ?? false;
  });

  /** Stops what no plugin allows. If one can't answer, nobody gets further. */
  const require = Effect.fnUntraced(function* (
    projectId: string,
    needed: NeededActions,
  ) {
    if (!(yield* allows(projectId, needed))) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }
  });

  /** What the person can't do to one thing. The owner has no limits. */
  const limits = Effect.fnUntraced(function* (projectId: string) {
    return (yield* accessTo(projectId))?.limits ?? [];
  });

  return {
    allows,
    require,
    limits,
    /** The projects that the person is in, for lists of more than one. */
    listAccess: () => read(),
  };
});

export class Checkpoint extends Context.Service<Checkpoint>()(
  '@texivora/backend/Checkpoint',
  { make: makeCheckpoint },
) {
  static layer = Layer.effect(Checkpoint, Checkpoint.make);
}
