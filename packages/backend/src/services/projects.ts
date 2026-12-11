import {
  applications,
  auditEvents,
  partTargets,
  projectParts,
} from '@texivora/database/schema';
import {
  type CanvasView,
  projectInput,
  projectType,
  typeParts,
} from '@texivora/kernel';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { parseInput } from './input';
import { ownsWorkspace } from './ownership';

const makeProjects = Effect.gen(function* () {
  const database = yield* Database;
  const legacy = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  const createProject = Effect.fnUntraced(function* (
    workspaceId: string,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const value = yield* parseInput(projectInput, input);
    const id = crypto.randomUUID();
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
            projectType: value.type,
            iconSource: 'monogram',
          })
          .returning(),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId,
          applicationId: id,
          operation: 'project.created',
          executionId: execution.id,
        }),
      ],
    );

    return records[0]!;
  });

  /**
   * Changes a project's type and the parts it implies: parts the new type
   * needs are added or restored, and the others are archived with their data
   * kept. Every project keeps its Web app, archived when the type has no
   * pages.
   */
  const changeProjectType = Effect.fnUntraced(function* (
    id: string,
    expectedRevision: number,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const type = yield* parseInput(projectType, input);
    const project = yield* legacy.requireApplication(id, 'manage');
    const authorized = sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${id} AND workspace_id = ${project.workspaceId} AND configuration_revision = ${expectedRevision})`;
    const [parts, live] = yield* Effect.all([
      database.query(() =>
        db
          .select({
            id: projectParts.id,
            kind: projectParts.kind,
            archivedAt: projectParts.archivedAt,
          })
          .from(projectParts)
          .where(eq(projectParts.applicationId, id)),
      ),
      database.query(() =>
        db
          .select({ id: partTargets.id })
          .from(partTargets)
          .where(
            and(
              eq(partTargets.applicationId, id),
              isNotNull(partTargets.liveReleaseId),
            ),
          ),
      ),
    ]);
    const wanted = typeParts(type);
    const now = new Date();
    const audit = (operation: string) =>
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: id,
        operation,
        executionId: execution.id,
      });
    const changes = (['web', 'backend', 'content'] as const).flatMap(
      (kind): BatchItem<'sqlite'>[] => {
        const existing = parts.filter((part) => part.kind === kind);
        const active = existing.filter((part) => !part.archivedAt);

        if (wanted[kind] && active.length === 0) {
          const restored = existing.map((part) => part.id);

          return restored.length > 0
            ? [
                db
                  .update(projectParts)
                  .set({
                    archivedAt: null,
                    revision: sql`${projectParts.revision} + 1`,
                    updatedAt: now,
                  })
                  .where(inArray(projectParts.id, restored)),
                audit('part.restored'),
              ]
            : [
                db.insert(projectParts).values({
                  id: crypto.randomUUID(),
                  applicationId: id,
                  kind,
                  name: kind === 'backend' ? 'Backend' : 'Content',
                }),
                audit('part.added'),
              ];
        }

        if (!wanted[kind] && active.length > 0) {
          return [
            db
              .update(projectParts)
              .set({
                archivedAt: now,
                revision: sql`${projectParts.revision} + 1`,
                updatedAt: now,
              })
              .where(
                inArray(
                  projectParts.id,
                  active.map((part) => part.id),
                ),
              ),
            audit('part.archived'),
          ];
        }

        return [];
      },
    );
    // An archived Web app has no site, so a published one comes down in the
    // same change rather than staying live with no way to unpublish it.
    const unpublish = !wanted.web && live.length > 0;
    const [, records] = yield* database.commit(authorized, [
      db
        .update(applications)
        .set({
          projectType: type,
          configurationRevision: sql`${applications.configurationRevision} + 1`,
        })
        .where(eq(applications.id, id))
        .returning(),
      audit('project.type_changed'),
      ...changes,
      ...(unpublish
        ? [
            db
              .update(partTargets)
              .set({ liveReleaseId: null, autoPublish: false })
              .where(eq(partTargets.applicationId, id)),
            audit('project.unpublished'),
          ]
        : []),
    ]);

    return records[0]!;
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
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: id,
        operation: 'project.canvas_view_changed',
        executionId: execution.id,
      }),
    ]);

    return { canvasView };
  });

  return {
    listProjects: legacy.listApplications,
    setCanvasView,
    createProject,
    changeProjectType,
  };
});

export class Projects extends Context.Service<Projects>()(
  '@texivora/backend/Projects',
  { make: makeProjects },
) {
  static layer = Layer.effect(Projects, Projects.make);
}
