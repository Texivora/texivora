import {
  auditEvents,
  pageRevisions,
  projectPages,
  projectThemes,
  themeRevisions,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  pageDocument,
  projectTheme,
  ThemeConflictError,
  ThemeTokenInUseError,
  tokenUses,
} from '@texivora/kernel';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';

const makeThemes = Effect.gen(function* () {
  const database = yield* Database;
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
    yield* applicationsService.requireApplication(projectId, 'read');

    return yield* currentTheme(projectId);
  });

  // The tokens the saved pages of the project use, in any of its apps.
  const usedTokens = Effect.fnUntraced(function* (projectId: string) {
    const rows = yield* database.query(() =>
      db
        .select({ document: pageRevisions.document })
        .from(projectPages)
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

    return new Set(documents.flatMap((document) => [...tokenUses(document)]));
  });

  /**
   * Saves a new revision of the theme. Only the project's owner can, and a
   * token a saved page still uses cannot be deleted.
   */
  const saveTheme = Effect.fnUntraced(function* (
    projectId: string,
    expectedRevision: number,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'manage',
    );
    const theme = yield* parseInput(projectTheme, input);
    const current = yield* currentTheme(projectId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new ThemeConflictError(undefined));
    }

    const kept = new Set(
      [theme.colors, theme.spacing, theme.radii, theme.textStyles].flatMap(
        (tokens) => tokens.map((token) => token.id),
      ),
    );
    const used = yield* usedTokens(projectId);

    if ([...used].some((id) => !kept.has(id))) {
      return yield* Effect.fail(new ThemeTokenInUseError(undefined));
    }

    const revision = expectedRevision + 1;
    const updatedAt = new Date();

    yield* database
      .commit(
        sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM project_themes WHERE application_id = ${projectId} AND revision = ${expectedRevision})`,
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
          }),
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

  return { currentTheme, getTheme, saveTheme };
});

export class Themes extends Context.Service<Themes>()(
  '@texivora/backend/Themes',
  { make: makeThemes },
) {
  static layer = Layer.effect(Themes, Themes.make);
}
