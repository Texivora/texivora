import {
  auditEvents,
  pageRevisions,
  projectPages,
  projectParts,
  projectThemes,
  themeRevisions,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  expandCopies,
  type ProjectTheme,
  pageDocument,
  projectTheme,
  ThemeConflictError,
  ThemeTokenInUseError,
  tokenUses,
  WebsiteThemeError,
} from '@texivora/kernel';
import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { parseWebAddress } from '../website/address';
import { readWebsiteTheme } from '../website/read';
import { Actor } from './actor';
import { Applications } from './applications';
import { Checkpoint } from './checkpoint';
import { Database } from './database';
import { Execution } from './execution';
import { readHidden } from './hidden-content';
import { underHourlyLimit } from './hourly-limit';
import { parseInput } from './input';
import { isInProject } from './ownership';
import { savedComponents } from './saved-components';
import { shownPageName } from './saved-pages';

/** How many websites can be read in an hour, in all workspaces of an owner. */
const websitesPerHour = 30;

function tokenIds(theme: ProjectTheme) {
  return [theme.colors, theme.spacing, theme.radii, theme.textStyles].flatMap(
    (tokens) => tokens.map((token) => token.id),
  );
}

const makeThemes = Effect.gen(function* () {
  const database = yield* Database;
  const checkpoint = yield* Checkpoint;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  // The current revision, without checking who asks.
  const currentTheme = Effect.fnUntraced(function* (projectId: string) {
    const [record] = yield* database.query(() =>
      db
        .select({
          revision: projectThemes.revision,
          updatedAt: projectThemes.updatedAt,
          document: themeRevisions.document,
        })
        .from(projectThemes)
        .innerJoin(
          themeRevisions,
          and(
            eq(themeRevisions.applicationId, projectThemes.applicationId),
            eq(themeRevisions.revision, projectThemes.revision),
          ),
        )
        .where(eq(projectThemes.applicationId, projectId)),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const theme = yield* parseInput(projectTheme, JSON.parse(record.document));

    return { revision: record.revision, updatedAt: record.updatedAt, theme };
  });

  /** The project's saved theme, for anyone who can read the project. */
  const getTheme = Effect.fnUntraced(function* (projectId: string) {
    yield* applicationsService.requireApplication(
      projectId,
      'workspace.viewProject',
    );

    return yield* currentTheme(projectId);
  });

  // The tokens each saved page of the project uses, in any of its apps.
  const usedTokens = Effect.fnUntraced(function* (projectId: string) {
    const hidden = yield* readHidden(projectId).pipe(
      Effect.provideService(Checkpoint, checkpoint),
    );
    const rows = yield* database.query(() =>
      db
        .select({
          name: projectPages.name,
          id: projectPages.id,
          app: projectParts.name,
          partId: projectPages.partId,
          document: pageRevisions.document,
        })
        .from(projectPages)
        .leftJoin(projectParts, eq(projectParts.id, projectPages.partId))
        .innerJoin(
          pageRevisions,
          and(
            eq(pageRevisions.pageId, projectPages.id),
            eq(pageRevisions.applicationId, projectPages.applicationId),
            eq(pageRevisions.revision, projectPages.revision),
          ),
        )
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
          ),
        ),
    );
    const documents = yield* Effect.forEach(rows, (row) =>
      parseInput(pageDocument, JSON.parse(row.document)),
    );
    // Pages of different apps can share a name, so name the app when there
    // is more than one.
    const apps = new Set(rows.map((row) => row.partId));

    const saved = yield* savedComponents(projectId).pipe(
      Effect.provideService(Database, database),
    );
    const { components } = saved.components;

    // Copies use the tokens of their components' designs, and a design
    // uses its own even before it is placed.
    return [
      ...rows.map(({ id, name, app }, index) => {
        const shown = shownPageName({
          name,
          hidden: hidden.pages.includes(id),
        });

        return {
          name: apps.size > 1 && app ? `${app} / ${shown}` : shown,
          tokens: tokenUses(expandCopies(documents[index]!, components)),
        };
      }),
      ...components.map((item) => ({
        name: `${item.name} component`,
        tokens: tokenUses(item.design),
      })),
    ];
  });

  /**
   * Saves a new revision of the theme. Only the project's owner can, and a
   * token a saved page still uses cannot be deleted.
   */
  const saveTheme = Effect.fnUntraced(function* (
    projectId: string,
    expectedRevision: number,
    input: unknown,
    /** What else has to be true, and what else is saved, with the theme. */
    {
      allowed = sql`TRUE`,
      statements = [],
    }: { allowed?: SQL; statements?: BatchItem<'sqlite'>[] } = {},
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'theme.edit',
    );
    const theme = yield* parseInput(projectTheme, input);
    const current = yield* currentTheme(projectId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new ThemeConflictError(undefined));
    }

    // Only tokens this save deletes count. A page that already refers to a
    // missing token doesn't block unrelated changes; publishing reports it.
    const kept = new Set(tokenIds(theme));
    const deleted = new Set(
      tokenIds(current.theme).filter((id) => !kept.has(id)),
    );
    const pages = (yield* usedTokens(projectId)).filter((page) =>
      [...page.tokens].some((id) => deleted.has(id)),
    );

    if (pages.length > 0) {
      return yield* Effect.fail(
        new ThemeTokenInUseError({ pages: pages.map((page) => page.name) }),
      );
    }

    const revision = expectedRevision + 1;
    const updatedAt = new Date();

    yield* database
      .commit(
        sql`${isInProject(actor.id, projectId)} AND ${allowed} AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${expectedRevision})`,
        [
          db
            .update(projectThemes)
            .set({ revision, updatedAt })
            .where(eq(projectThemes.applicationId, projectId)),
          db.insert(themeRevisions).values({
            applicationId: projectId,
            revision,
            document: JSON.stringify(theme),
            actorId: actor.id,
          }),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'project_theme.saved',
            executionId: execution.id,
            agentId: execution.agent?.id,
          }),
          ...statements,
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Ownership was checked above, so the guard failed on a save that
          // landed first.
          () => Effect.fail(new ThemeConflictError(undefined)),
        ),
      );

    return { revision, updatedAt, theme };
  });

  /**
   * Reads the design of a website, for its values to be compared to the theme.
   * Nothing is stored except that it happened, which is also what the limit
   * counts.
   */
  const readWebsite = Effect.fnUntraced(function* (
    projectId: string,
    input: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'theme.edit',
    );
    const address = parseWebAddress(input);

    if (!address) {
      return yield* Effect.fail(new WebsiteThemeError({ reason: 'address' }));
    }

    const operation = 'project_theme.website_read';

    yield* database
      .commit(
        sql`${isInProject(actor.id, projectId)} AND ${underHourlyLimit(project.workspaceId, operation, websitesPerHour)}`,
        [
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation,
            executionId: execution.id,
            agentId: execution.agent?.id,
          }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Permission was checked above, so the guard failed on the limit.
          () => Effect.fail(new WebsiteThemeError({ reason: 'limit' })),
        ),
      );

    return yield* readWebsiteTheme(address);
  });

  return { currentTheme, getTheme, readWebsite, saveTheme };
});

export class Themes extends Context.Service<Themes>()(
  '@texivora/backend/Themes',
  { make: makeThemes },
) {
  static layer = Layer.effect(Themes, Themes.make);
}
