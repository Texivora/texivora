import { core, pageHead, siteHead } from '@texivora/core-plugin';
import {
  applications,
  projectAssets,
  projectParts,
} from '@texivora/database/schema';
import type { PageDocument } from '@texivora/kernel';
import type { SiteHead } from '@texivora/page-renderer';
import { contributionsTo } from '@texivora/plugin-sdk';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { DatabaseError } from '../errors';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { type IncludedServer, IncludedServers } from './included-servers';
import { askPlugin, installedIn, isAction } from './plugin-questions';

type Described = {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
};
type DescribedPage = { id: string; document: Pick<PageDocument, 'settings'> };

/** Whether a plugin says what browsers and search engines see of a site. */
function describesSites({ plugin }: IncludedServer) {
  return contributionsTo(plugin, core, 'head').length > 0;
}

/**
 * Of each value, the first that a plugin gave. The values are in a fixed order,
 * so that the same answers are the same text.
 */
function together<Values extends object>(
  schema: z.ZodObject & z.ZodType<Values>,
  answers: readonly Values[],
): Values {
  return schema.parse(
    Object.fromEntries(
      schema.keyof().options.flatMap((key) => {
        const value = answers.find(
          (answer) => answer[key as keyof Values] !== undefined,
        )?.[key as keyof Values];

        return value === undefined ? [] : [[key, value]];
      }),
    ),
  );
}

const headOfSite = siteHead.omit({ pages: true });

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

  /**
   * What each plugin says about one site, with what the plugin is called. It
   * only gets what it keeps itself about the pages.
   */
  const ask = Effect.fnUntraced(function* (
    project: Described,
    appId: string,
    pages: readonly DescribedPage[] = [],
  ) {
    const actor = yield* Actor;
    const installed = yield* installedIn(database, describing, project.id);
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
                      pages: pages.flatMap(({ id, document }) => {
                        const values = document.settings?.[server.name];

                        return values ? [{ id, values }] : [];
                      }),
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
    pages: readonly DescribedPage[] = [],
  ) {
    const answers = (yield* ask(project, appId, pages)).map(
      (given) => given.answer,
    );
    const answer = together(
      headOfSite,
      answers.map(({ pages: _, ...given }) => given),
    );
    const pageAnswers = pages.map(({ id }) => ({
      id,
      ...together(
        pageHead,
        answers.flatMap((given) => given.pages?.[id] ?? []),
      ),
    }));
    const ids = [
      answer.icon,
      answer.image,
      ...pageAnswers.map((page) => page.image),
    ].filter((id) => id !== undefined);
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
                  sql`${projectAssets.id} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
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
      pages: new Map(
        pageAnswers.map(({ id, image: imageId, ...page }) => [
          id,
          { ...page, image: imageOf(imageId) },
        ]),
      ),
      answer: JSON.stringify(answer),
    };
  });

  /** The images that plugins put in the heads of a project's sites. */
  const imageUsers = Effect.fnUntraced(function* (projectId: string) {
    const apps = yield* database.query(() =>
      db
        .select({
          appId: projectParts.id,
          app: projectParts.name,
          archived:
            sql<boolean>`${projectParts.archivedAt} IS NOT NULL`.mapWith(
              Boolean,
            ),
          project: applications,
        })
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
      ({ appId, app, archived, project }) =>
        ask(project, appId).pipe(
          Effect.map((given) =>
            given.map(({ plugin, answer }) => ({
              plugin,
              appId,
              app,
              archived,
              assetIds: [answer.icon, answer.image].filter(
                (id) => id !== undefined,
              ),
            })),
          ),
        ),
      { concurrency: 4 },
    );

    return answers.flat();
  });

  /** Whether a request may have changed what a plugin says about sites. */
  function changesHeads(pluginId: string, request: unknown) {
    return describing.some(({ id }) => id === pluginId) && isAction(request);
  }

  return { describe, imageUsers, changesHeads };
});

export class SiteHeads extends Context.Service<SiteHeads>()(
  '@texivora/backend/SiteHeads',
  { make: makeSiteHeads },
) {
  static layer = Layer.effect(SiteHeads, SiteHeads.make);
}
