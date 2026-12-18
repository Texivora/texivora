import {
  applications,
  auditEvents,
  backgroundJobs,
  projectCollections,
  workspaces,
} from '@texivora/database/schema';
import { AccessDeniedError, partId, sampleItemAmount } from '@texivora/kernel';
import { and, desc, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { ConfigurationError } from '../errors';
import { Actor } from './actor';
import { Applications } from './applications';
import { Collections } from './collections';
import { Database } from './database';
import { Execution } from './execution';
import { hasProjectPermission } from './ownership';

export const sampleJobInput = z
  .object({
    id: z.uuid(),
    projectId: z.uuid(),
    partId,
    collectionId: z.uuid(),
    count: sampleItemAmount,
    prompt: z.string().trim().max(500).default(''),
  })
  .strict();
export type SampleJobParams = { jobId: string; count: number };
export type SampleWorkflow = Pick<Workflow<SampleJobParams>, 'create' | 'get'>;

function makeJobs(workflow?: SampleWorkflow) {
  return Effect.gen(function* () {
    const database = yield* Database;
    const applicationsService = yield* Applications;
    const collections = yield* Collections;
    const execution = yield* Execution;
    const { db } = database;

    const enqueue = Effect.fnUntraced(function* (
      input: z.output<typeof sampleJobInput>,
    ) {
      const actor = yield* Actor;
      const project = yield* applicationsService.requireApplication(
        input.projectId,
        'design',
      );
      const collection = yield* collections.getCollection(
        input.projectId,
        input.partId,
        input.collectionId,
      );

      if (!workflow) {
        return yield* Effect.fail(new ConfigurationError(undefined));
      }

      const [existing] = yield* database.query(() =>
        db.select().from(backgroundJobs).where(eq(backgroundJobs.id, input.id)),
      );

      if (
        existing &&
        (existing.actorId !== actor.id ||
          existing.projectId !== input.projectId ||
          existing.collectionId !== input.collectionId)
      ) {
        return yield* Effect.fail(new AccessDeniedError(undefined));
      }

      if (!existing) {
        const allowed = hasProjectPermission(
          actor.id,
          input.projectId,
          'design',
        );
        yield* database.commit(
          sql`${allowed} AND NOT EXISTS (SELECT 1 FROM background_jobs WHERE id = ${input.id}) AND EXISTS (SELECT 1 FROM project_collections c JOIN project_parts p ON p.id = c.part_id WHERE c.id = ${input.collectionId} AND c.application_id = ${input.projectId} AND c.part_id = ${input.partId} AND c.revision = ${collection.revision} AND c.deleted_at IS NULL AND p.archived_at IS NULL)`,
          [
            db.insert(backgroundJobs).values({
              id: input.id,
              actorId: actor.id,
              workspaceId: project.workspaceId,
              projectId: input.projectId,
              partId: input.partId,
              collectionId: input.collectionId,
              collectionRevision: collection.revision,
              prompt: input.prompt,
              total: input.count,
              createdAt: Date.now(),
              updatedAt: Date.now(),
            }),
            db.insert(auditEvents).values({
              id: crypto.randomUUID(),
              actorId: actor.id,
              workspaceId: project.workspaceId,
              applicationId: project.id,
              operation: 'sample_job.created',
              executionId: execution.id,
            }),
          ],
        );
      }

      // The D1 row is the outbox. A cron retry handles an unavailable dispatcher.
      yield* Effect.tryPromise({
        try: () =>
          workflow.create({
            id: input.id,
            params: { jobId: input.id, count: existing?.total ?? input.count },
          }),
        catch: () => undefined,
      }).pipe(Effect.catch(() => Effect.succeed(undefined)));

      return { id: input.id };
    });

    const list = Effect.fnUntraced(function* () {
      const actor = yield* Actor;

      return yield* database.query(() =>
        db
          .select({
            id: backgroundJobs.id,
            actorId: backgroundJobs.actorId,
            workspaceId: backgroundJobs.workspaceId,
            workspace: workspaces.name,
            projectId: backgroundJobs.projectId,
            project: applications.name,
            partId: backgroundJobs.partId,
            collectionId: backgroundJobs.collectionId,
            collection: projectCollections.name,
            status: backgroundJobs.status,
            completed: backgroundJobs.completed,
            total: backgroundJobs.total,
            updatedAt: backgroundJobs.updatedAt,
          })
          .from(backgroundJobs)
          .innerJoin(
            applications,
            eq(applications.id, backgroundJobs.projectId),
          )
          .innerJoin(workspaces, eq(workspaces.id, backgroundJobs.workspaceId))
          .innerJoin(
            projectCollections,
            eq(projectCollections.id, backgroundJobs.collectionId),
          )
          .where(
            and(
              eq(backgroundJobs.actorId, actor.id),
              hasProjectPermission(
                actor.id,
                sql`background_jobs.project_id`,
                'design',
              ),
            ),
          )
          .orderBy(desc(backgroundJobs.createdAt))
          .limit(100),
      );
    });

    return { enqueue, list };
  });
}

export class Jobs extends Context.Service<
  Jobs,
  Effect.Success<ReturnType<typeof makeJobs>>
>()('@texivora/backend/Jobs') {
  static layer(workflow?: SampleWorkflow) {
    return Layer.effect(Jobs, makeJobs(workflow));
  }
}
