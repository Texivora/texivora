import { core, siteHead } from '@texivora/core-plugin';
import {
  applications,
  projectAssets,
  projectParts,
  projectPlugins,
} from '@texivora/database/schema';
import type { SiteHead } from '@texivora/page-renderer';
import { contributionsTo } from '@texivora/plugin-sdk';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { askPlugin } from './plugin-questions';

type Answer = z.output<typeof siteHead>;
type Described = {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
};

/** Whether a plugin says what browsers and search engines see of a site. */
function describesSites({ plugin }: IncludedServer) {
  return contributionsTo(plugin, core, 'head').length > 0;
}

/** Without what nobody said, so that the same answers are the same text. */
function together(answers: readonly Answer[]): Answer {
  const given = (key: keyof Answer) =>
    answers.find((answer) => answer[key] !== undefined)?.[key];

  return siteHead.parse(
    Object.fromEntries(
      siteHead.keyof().options.flatMap((key) => {
        const value = given(key);

        return value === undefined ? [] : [[key, value]];
      }),
    ),
  );
}

/**
 * Asks the plugins what goes in the head of a site. It knows none of them, and
 * they give values, never markup.
 */
const makeSiteHeads = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const servers = yield* IncludedServers;
  const { db } = database;
  const describing = servers.filter(describesSites);

  /** The plugins that a project has, with what each of them is installed as. */
  const readInstalled = Effect.fnUntraced(function* (projectId: string) {
    const installable = describing.filter(({ isBuiltIn }) => !isBuiltIn);
    const rows =
      installable.length === 0
        ? []
        : yield* database.query(() =>
            db
              .select({
                id: projectPlugins.id,
                pluginId: projectPlugins.pluginId,
              })
              .from(projectPlugins)
              .where(
                and(
                  eq(projectPlugins.applicationId, projectId),
                  inArray(
                    projectPlugins.pluginId,
                    installable.map(({ id }) => id),
                  ),
                  sql`NOT EXISTS (SELECT 1 FROM plugin_installations WHERE id = ${projectPlugins.id} AND enabled = 0)`,
                ),
              ),
          );

    return describing.flatMap((server) => {
      if (server.isBuiltIn) {
        return [{ server, installationId: server.id }];
      }

      const row = rows.find(({ pluginId }) => pluginId === server.id);

      return row ? [{ server, installationId: row.id }] : [];
    });
  });

  /** What each plugin says about one site, with what the plugin is called. */
  const ask = Effect.fnUntraced(function* (project: Described, appId: string) {
    const actor = yield* Actor;
    const installed = yield* readInstalled(project.id);
    const answers = yield* Effect.tryPromise({
      try: () =>
        Promise.all(
          installed.flatMap(({ server, installationId }) =>
            contributionsTo(server.plugin, core, 'head').map(
              async ({ value }) => ({
                plugin: server.plugin.name,
                answer: siteHead.parse(
                  await askPlugin(database, server, {
                    answeredBy: value.describes,
                    input: {
                      appId,
                      name: project.name,
                      description: project.description,
                    },
                    scope: {
                      workspaceId: project.workspaceId,
                      applicationId: project.id,
                      installationId,
                    },
                    actorId: actor.id,
                    executionId: execution.id,
                  }),
                ),
              }),
            ),
          ),
        ),
      catch: (cause) => new DatabaseError(undefined, { cause }),
    });

    return answers;
  });

  /**
   * What a site is called and described as, and what else goes in its head.
   * `answer` is what the plugins said, to tell whether it changed since.
   */
  const describe = Effect.fnUntraced(function* (
    project: Described,
    appId: string,
  ) {
    const answer = together(
      (yield* ask(project, appId)).map((given) => given.answer),
    );
    const ids = [answer.icon, answer.image].filter((id) => id !== undefined);
    // One that was deleted meanwhile is left out.
    const images =
      ids.length === 0
        ? []
        : yield* database.query(() =>
            db
              .select({
                assetId: projectAssets.id,
                contentType: projectAssets.contentType,
              })
              .from(projectAssets)
              .where(
                and(
                  eq(projectAssets.applicationId, project.id),
                  inArray(projectAssets.id, ids),
                  isNull(projectAssets.deletedAt),
                ),
              ),
          );
    const imageOf = (id: string | undefined) =>
      images.find(({ assetId }) => assetId === id);
    const [icon, image] = [imageOf(answer.icon), imageOf(answer.image)];
    const head: SiteHead = {
      ...(icon && { icon }),
      ...(image && { image }),
      ...(answer.isListed === false && { isListed: false }),
    };

    return {
      name: answer.title || project.name,
      description: answer.description || project.description,
      head: Object.keys(head).length > 0 ? head : undefined,
      answer: JSON.stringify(answer),
    };
  });

  /** The images that plugins put in the heads of a project's sites. */
  const imageUsers = Effect.fnUntraced(function* (projectId: string) {
    const apps = yield* database.query(() =>
      db
        .select({ appId: projectParts.id, project: applications })
        .from(projectParts)
        .innerJoin(
          applications,
          eq(applications.id, projectParts.applicationId),
        )
        .where(
          and(
            eq(projectParts.applicationId, projectId),
            eq(projectParts.kind, 'web'),
          ),
        ),
    );
    const answers = yield* Effect.forEach(
      apps,
      ({ appId, project }) => ask(project, appId),
      { concurrency: 4 },
    );

    return answers.flat().map(({ plugin, answer }) => ({
      plugin,
      assetIds: [answer.icon, answer.image].filter((id) => id !== undefined),
    }));
  });

  /** Whether a request may have changed what a plugin says about sites. */
  function changesHeads(pluginId: string, request: unknown) {
    return (
      describing.some(({ id }) => id === pluginId) &&
      z.object({ kind: z.literal('action') }).safeParse(request).success
    );
  }

  return { describe, imageUsers, changesHeads };
});

export class SiteHeads extends Context.Service<SiteHeads>()(
  '@texivora/backend/SiteHeads',
  { make: makeSiteHeads },
) {
  static layer = Layer.effect(SiteHeads, SiteHeads.make);
}
