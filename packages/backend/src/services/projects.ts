import { applications, auditEvents } from '@texivora/database/schema';
import {
  type CanvasView,
  projectInput,
  projectType,
  supportsPages,
} from '@texivora/kernel';
import { eq, sql } from 'drizzle-orm';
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

  const changeProjectType = Effect.fnUntraced(function* (
    id: string,
    expectedRevision: number,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const type = yield* parseInput(projectType, input);
    const project = yield* legacy.requireApplication(id, 'manage');
    const authorized = sql`${ownsWorkspace(actor.id, project.workspaceId)} AND EXISTS (SELECT 1 FROM applications WHERE id = ${id} AND workspace_id = ${project.workspaceId} AND configuration_revision = ${expectedRevision})`;
    // A project without pages has no site, so a published one comes down in
    // the same change rather than staying live with no way to unpublish it.
    const unpublish = !supportsPages(type) && project.liveReleaseId !== null;
    const [, records] = yield* database.commit(authorized, [
      db
        .update(applications)
        .set({
          projectType: type,
          configurationRevision: sql`${applications.configurationRevision} + 1`,
          ...(!supportsPages(type) && {
            liveReleaseId: null,
            autoPublish: false,
          }),
        })
        .where(eq(applications.id, id))
        .returning(),
      db.insert(auditEvents).values({
        id: crypto.randomUUID(),
        actorId: actor.id,
        workspaceId: project.workspaceId,
        applicationId: id,
        operation: 'project.type_changed',
        executionId: execution.id,
      }),
      ...(unpublish
        ? [
            db.insert(auditEvents).values({
              id: crypto.randomUUID(),
              actorId: actor.id,
              workspaceId: project.workspaceId,
              applicationId: id,
              operation: 'project.unpublished',
              executionId: execution.id,
            }),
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
