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
import { syncSampleControl } from './job-control';
import { hasProjectPermission } from './ownership';
import { sampleRequestWait } from './provider-budget';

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
export const sampleJobControlInput = z
  .object({
    id: z.uuid(),
    action: z.enum(['pause', 'resume', 'stop', 'clear']),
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
        'editor.editData',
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
          'editor.editData',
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

    const control = Effect.fnUntraced(function* (
      input: z.output<typeof sampleJobControlInput>,
    ) {
      const actor = yield* Actor;
      const [job] = yield* database.query(() =>
        db
          .select()
          .from(backgroundJobs)
          .where(
            and(
              eq(backgroundJobs.id, input.id),
              eq(backgroundJobs.actorId, actor.id),
            ),
          ),
      );

      if (!job) {
        return yield* Effect.fail(new AccessDeniedError(undefined));
      }

      yield* applicationsService.requireApplication(
        job.projectId,
        'editor.editData',
      );
      const command =
        input.action === 'pause'
          ? 'paused'
          : input.action === 'stop'
            ? 'stopped'
            : 'active';
      const allowed = sql`${hasProjectPermission(actor.id, job.projectId, 'editor.editData')} AND EXISTS (SELECT 1 FROM background_jobs WHERE id = ${input.id} AND actor_id = ${actor.id} ${input.action === 'clear' ? sql`AND (status IN ('completed', 'failed') OR command = 'stopped')` : sql`AND status IN ('queued', 'running') AND command <> 'stopped'`})`;
      yield* database.commit(allowed, [
        db
          .update(backgroundJobs)
          .set(
            input.action === 'clear'
              ? { dismissedAt: Date.now() }
              : { command, controlSynced: false, updatedAt: Date.now() },
          )
          .where(eq(backgroundJobs.id, input.id)),
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId: job.workspaceId,
          applicationId: job.projectId,
          operation: `sample_job.${input.action}`,
          executionId: execution.id,
        }),
      ]);

      if (input.action !== 'clear') {
        yield* Effect.tryPromise({
          try: () => syncSampleControl(db, workflow, input.id, command),
          catch: () => undefined,
        }).pipe(Effect.catch(() => Effect.succeed(undefined)));
      }

      return { id: input.id };
    });

    const list = Effect.fnUntraced(function* () {
      const actor = yield* Actor;

      const notifications = yield* database.query(() =>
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
            command: backgroundJobs.command,
            dismissedAt: backgroundJobs.dismissedAt,
            completed: backgroundJobs.completed,
            total: backgroundJobs.total,
            createdAt: backgroundJobs.createdAt,
            updatedAt: backgroundJobs.updatedAt,
            states:
              sql<string>`(SELECT json_group_object(position, status) FROM background_job_items WHERE job_id = ${backgroundJobs.id})`.mapWith(
                (value: unknown) =>
                  z
                    .record(
                      z.string(),
                      z.enum(['running', 'completed', 'failed']),
                    )
                    .parse(JSON.parse(z.string().parse(value))),
              ),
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
              sql`((${backgroundJobs.status} IN ('queued', 'running') AND ${backgroundJobs.command} <> 'stopped') OR ${backgroundJobs.id} IN (SELECT id FROM background_jobs WHERE actor_id = ${actor.id} AND (status IN ('completed', 'failed') OR command = 'stopped') ORDER BY created_at DESC, id DESC LIMIT 100))`,
              hasProjectPermission(
                actor.id,
                sql`background_jobs.project_id`,
                'editor.editData',
              ),
            ),
          )
          .orderBy(desc(backgroundJobs.createdAt)),
      );
      const waiting = notifications.some(
        (job) => job.status === 'queued' || job.status === 'running',
      )
        ? yield* database.query(() => sampleRequestWait(db))
        : null;

      return notifications.map((job) => ({
        ...job,
        title: 'Adding sample data',
        providerWaitUntil:
          job.status === 'queued' || job.status === 'running' ? waiting : null,
      }));
    });

    return { enqueue, list, control };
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
