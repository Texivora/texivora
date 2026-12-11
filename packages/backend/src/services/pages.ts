import {
  applications,
  auditEvents,
  pageRevisions,
  projectPages,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  createPageDocument,
  InvalidPageLinkError,
  PageSlugTakenError,
  pageDescription,
  pageDocument,
  pageName,
  pageSlug,
  pageTitle,
  RevisionConflictError,
  readPageDocument,
  supportsPages,
} from '@texivora/kernel';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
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

  // Slugs are unique among a project's pages that are not deleted.
  const slugInUse = (projectId: string, pageId: string, slug: string | null) =>
    slug === null
      ? Effect.succeed(false)
      : database
          .query(() =>
            db
              .select({ id: projectPages.id })
              .from(projectPages)
              .where(
                and(
                  eq(projectPages.applicationId, projectId),
                  eq(projectPages.slug, slug),
                  ne(projectPages.id, pageId),
                  isNull(projectPages.deletedAt),
                ),
              ),
          )
          .pipe(Effect.map((rows) => rows.length > 0));

  const listPages = Effect.fnUntraced(function* (projectId: string) {
    const { authorized } = yield* scope(projectId);

    return yield* database.query(() =>
      db
        .select()
        .from(projectPages)
        .where(
          and(
            eq(projectPages.applicationId, projectId),
            isNull(projectPages.deletedAt),
            authorized,
          ),
        )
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
        .select({
          page: projectPages,
          document: pageRevisions.document,
          title: pageRevisions.title,
          description: pageRevisions.description,
        })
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
            isNull(projectPages.deletedAt),
            authorized,
          ),
        ),
    );

    if (!record) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const stored: unknown = JSON.parse(record.document);
    const document = yield* parseInput(pageDocument, stored);
    const read = readPageDocument(stored);

    return {
      ...record.page,
      document,
      // What converting an older stored version could not keep exactly.
      conversionNotes: read.success ? read.notes : [],
      title: record.title ?? '',
      description: record.description ?? '',
    };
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

    // New pages are created in the current format, so nothing was converted.
    return { ...records[0]!, document, conversionNotes: [] };
  });

  const savePage = Effect.fnUntraced(function* (
    projectId: string,
    pageId: string,
    expectedRevision: number,
    input: {
      name: unknown;
      document: unknown;
      // Omitted details keep their current values.
      slug?: unknown;
      title?: unknown;
      description?: unknown;
    },
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    const current = yield* getPage(projectId, pageId);
    const name = yield* parseInput(pageName, input.name);
    const document = yield* parseInput(pageDocument, input.document);
    // An empty slug clears it, so publishing derives one from the name again.
    const slug =
      input.slug === undefined
        ? current.slug
        : (yield* parseInput(pageSlug.or(z.literal('')), input.slug)) || null;
    const title = yield* parseInput(pageTitle, input.title ?? current.title);
    const description = yield* parseInput(
      pageDescription,
      input.description ?? current.description,
    );
    const slugTaken = slugInUse(projectId, pageId, slug);

    if (yield* slugTaken) {
      return yield* Effect.fail(new PageSlugTakenError(undefined));
    }

    const targets = document.nodes.flatMap((node) =>
      node.action?.type === 'navigate' ? [node.action.pageId] : [],
    );
    const validTargets = sql`NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(targets)}) target WHERE NOT EXISTS (SELECT 1 FROM project_pages WHERE id = target.value AND application_id = ${projectId} AND deleted_at IS NULL))`;
    // Other projects' pages read as missing, so the error reveals nothing about them.
    const linksValid = listPages(projectId).pipe(
      Effect.map((pages) =>
        targets.every((id) => pages.some((page) => page.id === id)),
      ),
    );

    if (!(yield* linksValid)) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    const revision = expectedRevision + 1;
    const [, records] = yield* database
      .commit(
        sql`${authorized} AND ${validTargets} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND revision = ${expectedRevision} AND deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM project_pages WHERE application_id = ${projectId} AND slug = ${slug} AND id <> ${pageId} AND deleted_at IS NULL)`,
        [
          db
            .update(projectPages)
            .set({ name, revision, slug })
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
            title: title || null,
            description: description || null,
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
          // A target deleted or a slug taken while saving fails the same
          // guard as a stale revision.
          () =>
            Effect.all([linksValid, slugTaken]).pipe(
              Effect.flatMap(([valid, taken]) =>
                Effect.fail(
                  !valid
                    ? new InvalidPageLinkError(undefined)
                    : taken
                      ? new PageSlugTakenError(undefined)
                      : new RevisionConflictError(undefined),
                ),
              ),
            ),
        ),
      );

    // Saving writes the current format, so the saved page has no conversion notes.
    return {
      ...records[0]!,
      document,
      title,
      description,
      conversionNotes: [],
    };
  });

  const deletePage = Effect.fnUntraced(function* (
    projectId: string,
    pageId: string,
    expectedRevision: number,
  ) {
    const { project, actor, authorized } = yield* scope(projectId);
    const current = yield* getPage(projectId, pageId);

    if (current.revision !== expectedRevision) {
      return yield* Effect.fail(new RevisionConflictError(undefined));
    }

    yield* database.commit(
      sql`${authorized} AND EXISTS (SELECT 1 FROM project_pages WHERE id = ${pageId} AND application_id = ${projectId} AND revision = ${expectedRevision} AND deleted_at IS NULL) AND (SELECT COUNT(*) FROM project_pages WHERE application_id = ${projectId} AND deleted_at IS NULL) > 1`,
      [
        db
          .update(projectPages)
          .set({ deletedAt: new Date() })
          .where(
            and(
              eq(projectPages.id, pageId),
              eq(projectPages.applicationId, projectId),
            ),
          ),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: project.workspaceId,
          applicationId: projectId,
          operation: 'page.deleted',
          executionId: execution.id,
        }),
      ],
    );
  });

  return { listPages, getPage, createPage, savePage, deletePage };
});

export class Pages extends Context.Service<Pages>()('@texivora/backend/Pages', {
  make: makePages,
}) {
  static layer = Layer.effect(Pages, Pages.make);
}
