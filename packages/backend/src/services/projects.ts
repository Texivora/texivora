import {
  applications,
  auditEvents,
  pageRevisions,
  partTargets,
  projectPages,
  projectParts,
  siteDomains,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  type AppPartKind,
  addablePartKind,
  appFrames,
  appPartKinds,
  BackendExistsError,
  type CanvasView,
  copyAppPages,
  createPageDocument,
  LastPartError,
  type LinkTarget,
  PartConflictError,
  pageDocument,
  partName,
  partNames,
  projectInput,
  startingPointTypes,
  withPageFrame,
} from '@texivora/kernel';
import { and, asc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';
import { activeAppPart } from './parts';
import { Themes } from './themes';

type PartInput = { kind?: unknown; name?: unknown };
type CopyInput = PartInput & { sourcePartId: string };

/** The kinds of app a copy can be. */
const appPartKind = z.enum(appPartKinds);

// A commit guard that fails means the part changed under the request.
function isAccessDenied(error: unknown): error is AccessDeniedError {
  return error instanceof AccessDeniedError;
}

function failConflict() {
  return Effect.fail(new PartConflictError(undefined));
}

const makeProjects = Effect.gen(function* () {
  const database = yield* Database;
  const legacy = yield* Applications;
  const execution = yield* Execution;
  const themes = yield* Themes;
  const { db } = database;

  const audit = (
    actorId: string,
    workspaceId: string,
    projectId: string,
    operation: string,
  ) =>
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId,
      workspaceId,
      applicationId: projectId,
      operation,
      executionId: execution.id,
    });

  // A new app part with its Home page, and a site target for a Web app.
  const newApp = (projectId: string, kind: AppPartKind, name: string) => {
    const partId = crypto.randomUUID();
    const pageId = crypto.randomUUID();
    const document = withPageFrame(createPageDocument(), appFrames[kind]);

    return [
      db
        .insert(projectParts)
        .values({ id: partId, applicationId: projectId, kind, name })
        .returning(),
      ...(kind === 'web'
        ? [
            db.insert(partTargets).values({
              id: crypto.randomUUID(),
              partId,
              applicationId: projectId,
              platform: 'site',
            }),
          ]
        : []),
      db
        .insert(projectPages)
        .values({ id: pageId, applicationId: projectId, partId, name: 'Home' }),
      db.insert(pageRevisions).values({
        pageId,
        applicationId: projectId,
        revision: 1,
        name: 'Home',
        document: JSON.stringify(document),
      }),
    ] as const;
  };

  const createProject = Effect.fnUntraced(function* (
    workspaceId: string,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const value = yield* parseInput(projectInput, input);
    const id = crypto.randomUUID();
    // The starter trigger creates the parts the stored type implies; a Mobile
    // app start adds its Mobile app after it in the same batch.
    const [, records] = yield* database.commit(
      ownsWorkspace(actor.id, workspaceId),
      [
        db
          .insert(applications)
          .values({
            id,
            workspaceId,
            name: value.name,
            description: value.description,
            projectType: startingPointTypes[value.start],
            iconSource: 'monogram',
          })
          .returning(),
        audit(actor.id, workspaceId, id, 'project.created'),
        ...(value.start === 'mobile-app'
          ? newApp(id, 'mobile', partNames.mobile)
          : []),
      ],
    );

    return records[0]!;
  });

  const requirePart = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    const actor = yield* Actor;
    const project = yield* legacy.requireApplication(projectId, 'manage');
    const [part] = yield* database.query(() =>
      db
        .select()
        .from(projectParts)
        .where(
          and(
            eq(projectParts.id, partId),
            eq(projectParts.applicationId, projectId),
          ),
        ),
    );

    if (!part) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return { actor, project, part };
  });

  const partWhere = (
    projectId: string,
    partId: string,
    expectedRevision: number,
    archived: boolean,
  ) =>
    sql`EXISTS (SELECT 1 FROM project_parts WHERE id = ${partId} AND application_id = ${projectId} AND revision = ${expectedRevision} AND archived_at IS ${archived ? sql`NOT NULL` : sql`NULL`})`;
  const openBackend = (projectId: string) =>
    sql`EXISTS (SELECT 1 FROM project_parts WHERE application_id = ${projectId} AND kind = 'backend' AND archived_at IS NULL)`;

  const restorePart = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    expectedRevision: number,
  ) {
    const { actor, project, part } = yield* requirePart(projectId, partId);

    if (!part.archivedAt) {
      return yield* Effect.fail(new PartConflictError(undefined));
    }

    const backend = part.kind === 'backend';
    const [, records] = yield* database
      .commit(
        sql`${ownsWorkspace(actor.id, project.workspaceId)} AND ${partWhere(projectId, partId, expectedRevision, true)}${backend ? sql` AND NOT ${openBackend(projectId)}` : sql``}`,
        [
          db
            .update(projectParts)
            .set({
              archivedAt: null,
              revision: sql`${projectParts.revision} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(projectParts.id, partId))
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'part.restored'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError && backend,
          () =>
            database
              .query(() =>
                db
                  .select({ id: projectParts.id })
                  .from(projectParts)
                  .where(
                    and(
                      eq(projectParts.applicationId, projectId),
                      eq(projectParts.kind, 'backend'),
                      isNull(projectParts.archivedAt),
                    ),
                  ),
              )
              .pipe(
                Effect.flatMap((open) =>
                  Effect.fail(
                    open.length > 0
                      ? new BackendExistsError(undefined)
                      : new PartConflictError(undefined),
                  ),
                ),
              ),
        ),
        Effect.catchIf(isAccessDenied, failConflict),
      );

    return records[0]!;
  });

  /**
   * Adds an app with its Home page, or the project's Backend. A project has
   * one Backend, so adding one restores an archived Backend with its data.
   */
  const addPart = Effect.fnUntraced(function* (
    projectId: string,
    input: PartInput,
  ) {
    const actor = yield* Actor;
    const kind = yield* parseInput(addablePartKind, input.kind);
    const name =
      input.name === undefined
        ? partNames[kind]
        : yield* parseInput(partName, input.name);
    const project = yield* legacy.requireApplication(projectId, 'manage');
    const owned = ownsWorkspace(actor.id, project.workspaceId);

    if (kind !== 'backend') {
      const [, records] = yield* database.commit(owned, [
        ...newApp(projectId, kind, name),
        audit(actor.id, project.workspaceId, projectId, 'part.added'),
      ]);

      return records[0]!;
    }

    const backends = yield* database.query(() =>
      db
        .select()
        .from(projectParts)
        .where(
          and(
            eq(projectParts.applicationId, projectId),
            eq(projectParts.kind, 'backend'),
          ),
        ),
    );

    if (backends.some((part) => !part.archivedAt)) {
      return yield* Effect.fail(new BackendExistsError(undefined));
    }

    const archived = backends[0];

    if (archived) {
      return yield* restorePart(projectId, archived.id, archived.revision);
    }

    const [, records] = yield* database
      .commit(sql`${owned} AND NOT ${openBackend(projectId)}`, [
        db
          .insert(projectParts)
          .values({
            id: crypto.randomUUID(),
            applicationId: projectId,
            kind,
            name,
          })
          .returning(),
        audit(actor.id, project.workspaceId, projectId, 'part.added'),
      ])
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.fail(new BackendExistsError(undefined)),
        ),
      );

    return records[0]!;
  });

  /**
   * Archives a part and keeps its data. An archived Web app's site goes
   * offline and lets go of its domains in the same change; its releases stay.
   */
  const archivePart = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    expectedRevision: number,
  ) {
    const { actor, project, part } = yield* requirePart(projectId, partId);

    if (part.archivedAt) {
      return yield* Effect.fail(new PartConflictError(undefined));
    }

    const others = yield* database.query(() =>
      db
        .select({ id: projectParts.id })
        .from(projectParts)
        .where(
          and(
            eq(projectParts.applicationId, projectId),
            ne(projectParts.id, partId),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (others.length === 0) {
      return yield* Effect.fail(new LastPartError(undefined));
    }

    const [, records] = yield* database
      .commit(
        sql`${ownsWorkspace(actor.id, project.workspaceId)} AND ${partWhere(projectId, partId, expectedRevision, false)} AND EXISTS (SELECT 1 FROM project_parts WHERE application_id = ${projectId} AND id <> ${partId} AND archived_at IS NULL)`,
        [
          db
            .update(projectParts)
            .set({
              archivedAt: new Date(),
              revision: sql`${projectParts.revision} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(projectParts.id, partId))
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'part.archived'),
          // Decided inside the batch, so a publish that commits after the
          // reads above still goes offline and is recorded.
          db.insert(auditEvents).select(
            db
              .select({
                id: sql<string>`${crypto.randomUUID()}`.as('id'),
                actorId: sql<string>`${actor.id}`.as('actor_id'),
                workspaceId: sql<string>`${project.workspaceId}`.as(
                  'workspace_id',
                ),
                applicationId: sql<string>`${projectId}`.as('application_id'),
                operation: sql<string>`'project.unpublished'`.as('operation'),
                executionId: sql<string>`${execution.id}`.as('execution_id'),
                createdAt: sql<Date>`unixepoch() * 1000`.as('created_at'),
                agentId: sql<null>`NULL`.as('agent_id'),
              })
              .from(partTargets)
              .where(
                and(
                  eq(partTargets.partId, partId),
                  isNotNull(partTargets.liveReleaseId),
                ),
              )
              .limit(1),
          ),
          db
            .update(partTargets)
            .set({ liveReleaseId: null, autoPublish: false })
            .where(eq(partTargets.partId, partId)),
          db
            .update(siteDomains)
            .set({ status: 'unproven' })
            .where(
              inArray(
                siteDomains.targetId,
                db
                  .select({ id: partTargets.id })
                  .from(partTargets)
                  .where(eq(partTargets.partId, partId)),
              ),
            ),
        ],
      )
      .pipe(Effect.catchIf(isAccessDenied, failConflict));

    return records[0]!;
  });

  const renamePart = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    expectedRevision: number,
    input: unknown,
  ) {
    const name = yield* parseInput(partName, input);
    const { actor, project } = yield* requirePart(projectId, partId);
    const [, records] = yield* database
      .commit(
        sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM project_parts WHERE id = ${partId} AND application_id = ${projectId} AND revision = ${expectedRevision})`,
        [
          db
            .update(projectParts)
            .set({
              name,
              revision: sql`${projectParts.revision} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(projectParts.id, partId))
            .returning(),
          audit(actor.id, project.workspaceId, projectId, 'part.renamed'),
        ],
      )
      .pipe(Effect.catchIf(isAccessDenied, failConflict));

    return records[0]!;
  });

  /**
   * Adds an app that starts as a copy of another: every page of the source
   * app, rebased for the new app's size class and drawn in its frame, with
   * links between them pointing at the copies. Copied pages keep their
   * slugs, which are unique per app; only a Web app gets a site target, and
   * it has no address until the owner publishes it. Returns the new part and
   * what each page could not keep exactly.
   */
  const copyPart = Effect.fnUntraced(function* (
    projectId: string,
    input: CopyInput,
  ) {
    const actor = yield* Actor;
    const kind = yield* parseInput(appPartKind, input.kind);
    const name =
      input.name === undefined
        ? partNames[kind]
        : yield* parseInput(partName, input.name);
    const project = yield* legacy.requireApplication(projectId, 'manage');
    const [source] = yield* database.query(() =>
      db
        .select()
        .from(projectParts)
        .where(
          and(
            eq(projectParts.id, input.sourcePartId),
            eq(projectParts.applicationId, projectId),
            inArray(projectParts.kind, [...appPartKinds]),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (!source) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const pages = yield* database.query(() =>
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
            eq(projectPages.partId, source.id),
            isNull(projectPages.deletedAt),
          ),
        )
        .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
    );
    const documents = yield* Effect.forEach(pages, (record) =>
      parseInput(pageDocument, JSON.parse(record.document)),
    );
    const pageIds = new Map(
      pages.map((record) => [record.page.id, crypto.randomUUID()]),
    );
    // The theme tells which elements the copy draws at other sizes.
    const { theme } = yield* themes.currentTheme(projectId);
    const copies = copyAppPages(
      pages.map((record, index) => ({
        id: record.page.id,
        document: documents[index]!,
      })),
      source.kind as AppPartKind,
      kind,
      pageIds,
      theme,
    );

    // A copy carries overrides the original did not need, so it can outgrow
    // the size a page may have. Nothing is created then.
    yield* Effect.forEach(copies, (copy) =>
      parseInput(pageDocument, copy.document),
    );
    const partId = crypto.randomUUID();
    // Copies keep their order, which follows when pages were created.
    const createdAt = Date.now();
    const [, records] = yield* database.commit(
      sql`${ownsWorkspace(actor.id, project.workspaceId)} AND ${activeAppPart(projectId, source.id)}`,
      [
        db
          .insert(projectParts)
          .values({ id: partId, applicationId: projectId, kind, name })
          .returning(),
        ...(kind === 'web'
          ? [
              db.insert(partTargets).values({
                id: crypto.randomUUID(),
                partId,
                applicationId: projectId,
                platform: 'site',
              }),
            ]
          : []),
        ...pages.flatMap((record, index) => {
          const copy = copies[index]!;

          return [
            db.insert(projectPages).values({
              id: copy.id,
              applicationId: projectId,
              partId,
              name: record.page.name,
              slug: record.page.slug,
              createdAt: new Date(createdAt + index),
            }),
            db.insert(pageRevisions).values({
              pageId: copy.id,
              applicationId: projectId,
              revision: 1,
              name: record.page.name,
              document: JSON.stringify(copy.document),
              title: record.title,
              description: record.description,
            }),
          ];
        }),
        audit(actor.id, project.workspaceId, projectId, 'part.copied'),
      ],
    );

    return {
      part: records[0]!,
      notes: copies.flatMap((copy, index) =>
        copy.notes.length > 0
          ? [
              {
                pageId: copy.id,
                pageName: pages[index]!.page.name,
                notes: copy.notes,
              },
            ]
          : [],
      ),
    };
  });

  const setCanvasView = Effect.fnUntraced(function* (
    id: string,
    canvasView: CanvasView | null,
  ) {
    const actor = yield* Actor;
    const project = yield* legacy.requireApplication(id, 'manage');
    yield* database.commit(ownsWorkspace(actor.id, project.workspaceId), [
      db
        .update(applications)
        .set({ canvasView })
        .where(eq(applications.id, id)),
      audit(actor.id, project.workspaceId, id, 'project.canvas_view_changed'),
    ]);

    return { canvasView };
  });

  const setLinkTarget = Effect.fnUntraced(function* (
    id: string,
    linkTarget: LinkTarget | null,
  ) {
    const actor = yield* Actor;
    const project = yield* legacy.requireApplication(id, 'manage');
    yield* database.commit(ownsWorkspace(actor.id, project.workspaceId), [
      db
        .update(applications)
        .set({ linkTarget })
        .where(eq(applications.id, id)),
      audit(actor.id, project.workspaceId, id, 'project.link_target_changed'),
    ]);

    return { linkTarget };
  });

  return {
    listProjects: legacy.listApplications,
    setCanvasView,
    setLinkTarget,
    createProject,
    addPart,
    copyPart,
    archivePart,
    restorePart,
    renamePart,
  };
});

export class Projects extends Context.Service<Projects>()(
  '@texivora/backend/Projects',
  { make: makeProjects },
) {
  static layer = Layer.effect(Projects, Projects.make);
}
