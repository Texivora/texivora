import {
  applications,
  auditEvents,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  createPageDocument,
  pageDocument,
  pageName,
  RevisionConflictError,
  supportsPages,
} from '@texivora/kernel';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';

const makePages = Effect.gen(function* () {
  const database = yield* Database;
  const applicationsService = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  const scope = Effect.fnUntraced(function* (projectId: string) {
    const actor = yield* Actor;
    const project = yield* applicationsService.requireApplication(
      projectId,
      'manage',
    );

    if (!supportsPages(project.projectType)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return {
      project,
      actor,
      authorized: sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${projectId} AND project_type IN ('application', 'static-site'))`,
    };
  });

  const listPages = Effect.fnUntraced(function* (projectId: string) {
    const { authorized } = yield* scope(projectId);

    return yield* database.query(() =>
      db
        .select()
        .from(projectPages)
        .where(and(eq(projectPages.applicationId, projectId), authorized))
        .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
    );
  });

  const getPage = Effect.fnUntraced(function* (
    projectId: string,
    pageId: string,
  ) {
    const { authorized } = yield* scope(projectId);
    const [record] = yield* database.query(() =>
      db
        .select({ page: projectPages, document: pageRevisions.document })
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
            eq(projectPages.id, pageId),
            authorized,
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const document = yield* parseInput(
      pageDocument,
      JSON.parse(record.document),
    );

    return { ...record.page, document };
  });

  const createPage = Effect.fnUntraced(function* (
    projectId: string,
    input: unknown,
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    const name = yield* parseInput(pageName, input);
    const id = crypto.randomUUID();
    const document = createPageDocument();
    const [, records] = yield* database.commit(authorized, [
      db
        .insert(projectPages)
        .values({ id, applicationId: projectId, name })
        .returning(),
      db.insert(pageRevisions).values({
        pageId: id,
        applicationId: projectId,
        revision: 1,
        name,
        document: JSON.stringify(document),
      }),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: projectId,
        operation: 'page.created',
        executionId: execution.id,
      }),
    ]);

    return { ...records[0]!, document };
  });

  const savePage = Effect.fnUntraced(function* (
    projectId: string,
    pageId: string,
    expectedRevision: number,
    input: { name: unknown; document: unknown },
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    const current = yield* getPage(projectId, pageId);
    const name = yield* parseInput(pageName, input.name);
    const document = yield* parseInput(pageDocument, input.document);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const revision = expectedRevision + 1;
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND revision = ${expectedRevision})`,
        [
          db
            .update(projectPages)
            .set({ name, revision })
            .where(
              and(
                eq(projectPages.id, pageId),
                eq(projectPages.applicationId, projectId),
              ),
            )
            .returning(),
          db.insert(pageRevisions).values({
            pageId,
            applicationId: projectId,
            revision,
            name,
            document: JSON.stringify(document),
          }),
          db.insert(auditEvents).values({
            id: crypto.randomUUID(),
            actorId: actor.id,
            workspaceId: project.workspaceId,
            applicationId: projectId,
            operation: 'page.saved',
            executionId: execution.id,
          }),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new RevisionConflictError(undefined)),
        ),
      );

    return { ...records[0]!, document };
  });

  return { listPages, getPage, createPage, savePage };
});

export class Pages extends Context.Service<Pages>()('@texivora/backend/Pages', {
  make: makePages,
}) {
  static layer = Layer.effect(Pages, Pages.make);
}
