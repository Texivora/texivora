import { createDatabase } from '@texivora/database';
import { auditEvents, backgroundJobs } from '@texivora/database/schema';
import { CollectionConflictError } from '@texivora/kernel';
import { and, eq, lt } from 'drizzle-orm';
import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { Actor } from '../services/actor';
import { Applications } from '../services/applications';
import { Collections } from '../services/collections';
import { Database } from '../services/database';
import { hasProjectPermission } from '../services/ownership';
import { type BackendEnvironment, createServices } from './services';

/** Trusted Workflow entry point. Actor and resource scope come from the persisted job. */
export async function runSampleJobBatch(
  environment: BackendEnvironment,
  id: string,
  offset: number,
) {
  const { db } = createDatabase(environment.DB);
  const [job] = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.id, id));

  if (!job || job.completed > offset || job.status === 'completed') {
    return;
  }

  if (job.completed !== offset || job.status === 'failed') {
    throw new Error('Job cannot run this batch.');
  }

  const executionId = id;
  const logger = createOperationLogger(executionId, 'sample_job.create', {
    minimumLevel: environment.LOG_LEVEL,
  });
  const effect = Effect.gen(function* () {
    const applications = yield* Applications;
    const collections = yield* Collections;
    const database = yield* Database;
    yield* applications.requireApplication(job.projectId, 'design');
    const collection = yield* collections.getCollection(
      job.projectId,
      job.partId,
      job.collectionId,
    );

    if (collection.revision !== job.collectionRevision) {
      return yield* Effect.fail(new CollectionConflictError(undefined));
    }

    yield* database.commit(
      hasProjectPermission(job.actorId, job.projectId, 'design'),
      [
        database.db
          .update(backgroundJobs)
          .set({ status: 'running', updatedAt: Date.now() })
          .where(
            and(
              eq(backgroundJobs.id, id),
              eq(backgroundJobs.completed, offset),
            ),
          ),
      ],
    );
    yield* collections.addSampleItems(
      job.projectId,
      job.partId,
      job.collectionId,
      Math.min(5, job.total - offset),
      { source: 'ai', prompt: job.prompt },
      { id, offset, total: job.total, revision: job.collectionRevision },
    );
  });
  await Effect.runPromise(
    effect.pipe(
      Effect.provideService(Actor, { id: job.actorId, email: '', name: '' }),
      Effect.provide(
        createServices(environment, {
          id: executionId,
          headers: new Headers(),
          logger,
        }),
      ),
    ),
  );
}

/** Terminal failure is durable and deliberately excludes provider error details. */
export async function failSampleJob(
  environment: BackendEnvironment,
  id: string,
) {
  const { db } = createDatabase(environment.DB);
  const [job] = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.id, id));

  if (!job || job.completed === job.total || job.status === 'failed') {
    return;
  }

  await db.batch([
    db
      .update(backgroundJobs)
      .set({ status: 'failed', updatedAt: Date.now() })
      .where(
        and(eq(backgroundJobs.id, id), lt(backgroundJobs.completed, job.total)),
      ),
    db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId: job.actorId,
      workspaceId: job.workspaceId,
      applicationId: job.projectId,
      operation: 'sample_job.failed',
      executionId: id,
    }),
  ]);
}

/** Reconcile the transactional outbox even when no browser is open. */
export async function dispatchSampleJobs(environment: BackendEnvironment) {
  if (!environment.SAMPLE_JOBS) {
    return;
  }

  const { db } = createDatabase(environment.DB);
  const pending = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.status, 'queued'))
    .limit(50);

  for (const job of pending) {
    try {
      await environment.SAMPLE_JOBS.create({
        id: job.id,
        params: { jobId: job.id, count: job.total },
      });
    } catch {
      // Stable instance IDs make redispatch safe, including an already-running instance.
    }
  }
}
