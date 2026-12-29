import { createDatabase } from '@texivora/database';
import {
  auditEvents,
  backgroundJobItems,
  backgroundJobs,
} from '@texivora/database/schema';
import { CollectionConflictError } from '@texivora/kernel';
import { and, asc, eq, inArray, lt, ne } from 'drizzle-orm';
import { Effect } from 'effect';
import { createOperationLogger } from '../logging/logger';
import { Actor } from '../services/actor';
import {
  runSampleSchedule,
  type SampleSchedule,
} from '../services/adaptive-samples';
import { Applications } from '../services/applications';
import { Collections } from '../services/collections';
import { Database } from '../services/database';
import { SampleJobControl, syncSampleControl } from '../services/job-control';
import { hasProjectPermission } from '../services/ownership';
import { SampleRateLimit } from '../services/sample-rate-limit';
import { type BackendEnvironment, createServices } from './services';

/** Trusted Workflow entry point. Actor and resource scope come from the persisted job. */
export async function runSampleJobBatch(
  environment: BackendEnvironment,
  id: string,
  offset: number,
  index?: number,
) {
  const { db } = createDatabase(environment.DB);
  const [job] = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.id, id));

  if (
    !job ||
    (index === undefined && job.completed > offset) ||
    job.status === 'completed'
  ) {
    return;
  }

  if (job.command !== 'active') {
    throw new SampleJobControl(job.command);
  }

  if (index !== undefined) {
    await db
      .insert(backgroundJobItems)
      .values({ jobId: id, position: index, status: 'running' })
      .onConflictDoNothing();
    const [item] = await db
      .select()
      .from(backgroundJobItems)
      .where(
        and(
          eq(backgroundJobItems.jobId, id),
          eq(backgroundJobItems.position, index),
        ),
      );

    if (item?.status === 'completed') {
      return;
    }
  }

  if (
    (index === undefined && job.completed !== offset) ||
    job.status === 'failed'
  ) {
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
    yield* applications.requireApplication(job.projectId, 'editor.editData');
    const collection = yield* collections.getCollection(
      job.projectId,
      job.partId,
      job.collectionId,
    );

    if (collection.revision !== job.collectionRevision) {
      return yield* Effect.fail(new CollectionConflictError(undefined));
    }

    yield* database.commit(
      hasProjectPermission(job.actorId, job.projectId, 'editor.editData'),
      [
        database.db
          .update(backgroundJobs)
          .set({ status: 'running', updatedAt: Date.now() })
          .where(
            and(
              eq(backgroundJobs.id, id),
              ...(index === undefined
                ? [eq(backgroundJobs.completed, offset)]
                : []),
            ),
          ),
      ],
    );
    yield* collections.addSampleItems(
      job.projectId,
      job.partId,
      job.collectionId,
      index === undefined ? Math.min(5, job.total - offset) : 1,
      {
        source: 'ai',
        prompt:
          index === undefined
            ? job.prompt
            : `${job.prompt}\nGenerate item ${index + 1} of ${job.total}; vary its fictional details.`.slice(
                0,
                500,
              ),
      },
      {
        id,
        offset,
        total: job.total,
        revision: job.collectionRevision,
        ...(index === undefined ? {} : { index }),
      },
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
  terminalWorkflow = false,
) {
  const { db } = createDatabase(environment.DB);
  const [job] = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.id, id));

  if (
    !job ||
    job.completed === job.total ||
    job.status === 'failed' ||
    job.command === 'stopped' ||
    (!terminalWorkflow && job.command !== 'active')
  ) {
    return;
  }

  await db.batch([
    db
      .update(backgroundJobs)
      .set({ status: 'failed', updatedAt: Date.now() })
      .where(
        and(
          eq(backgroundJobs.id, id),
          lt(backgroundJobs.completed, job.total),
          eq(backgroundJobs.command, job.command),
          inArray(backgroundJobs.status, ['queued', 'running']),
        ),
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
    .where(
      and(
        eq(backgroundJobs.status, 'queued'),
        ne(backgroundJobs.command, 'stopped'),
      ),
    )
    .limit(50);

  // Rotate through unfinished jobs so a terminal runtime cannot strand D1 progress.
  // A failed status lookup is transient and must never fail the job.
  const running = await db
    .select()
    .from(backgroundJobs)
    .where(
      and(
        inArray(backgroundJobs.status, ['queued', 'running']),
        ne(backgroundJobs.command, 'stopped'),
      ),
    )
    .orderBy(asc(backgroundJobs.updatedAt))
    .limit(50);

  for (const job of running) {
    try {
      const instance = await environment.SAMPLE_JOBS.get(job.id);
      const status = await instance.status();

      if (['errored', 'terminated', 'complete'].includes(status.status)) {
        await failSampleJob(environment, job.id, true);
      } else {
        await db
          .update(backgroundJobs)
          .set({ updatedAt: Date.now() })
          .where(eq(backgroundJobs.id, job.id));
      }
    } catch {
      // Retry inspection on the next scheduled reconciliation.
    }
  }

  const controls = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.controlSynced, false))
    .limit(100);

  for (const job of controls) {
    try {
      await syncSampleControl(db, environment.SAMPLE_JOBS, job.id, job.command);
    } catch {
      // Intent stays pending for the next scheduled reconciliation.
    }
  }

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

export async function runSampleJobItem(
  environment: BackendEnvironment,
  id: string,
  index: number,
) {
  await runSampleJobBatch(environment, id, 0, index);
}

export async function failSampleJobItem(
  environment: BackendEnvironment,
  id: string,
  index: number,
) {
  const { db } = createDatabase(environment.DB);
  await db
    .insert(backgroundJobItems)
    .values({ jobId: id, position: index, status: 'failed' })
    .onConflictDoUpdate({
      target: [backgroundJobItems.jobId, backgroundJobItems.position],
      set: { status: 'failed' },
      setWhere: eq(backgroundJobItems.status, 'running'),
    });
}

export async function runAdaptiveSampleJob(
  environment: BackendEnvironment,
  id: string,
  state: SampleSchedule,
) {
  const { db } = createDatabase(environment.DB);
  const [job] = await db
    .select()
    .from(backgroundJobs)
    .where(eq(backgroundJobs.id, id));

  if (!job || job.command === 'stopped') {
    return { ...state, pending: [], paused: false, stopped: true };
  }

  if (job.command === 'paused') {
    return { ...state, paused: true, stopped: false };
  }

  const failed = new Set(
    (
      await db
        .select({ position: backgroundJobItems.position })
        .from(backgroundJobItems)
        .where(
          and(
            eq(backgroundJobItems.jobId, id),
            eq(backgroundJobItems.status, 'failed'),
          ),
        )
    ).map((item) => item.position),
  );

  return runSampleSchedule(
    { ...state, paused: false, stopped: false },
    async (index) => {
      if (failed.has(index)) {
        return { status: 'skipped' };
      }

      try {
        await runSampleJobItem(environment, id, index);

        return { status: 'completed' };
      } catch (error) {
        let cause: unknown = error;

        for (let depth = 0; depth < 5 && cause instanceof Error; depth++) {
          if (cause instanceof SampleJobControl) {
            return { status: cause.command };
          }

          if (cause instanceof SampleRateLimit) {
            return { status: 'limited', retryAfterMs: cause.retryAfterMs };
          }

          cause = cause.cause;
        }

        return { status: 'failed' };
      }
    },
    (index) => failSampleJobItem(environment, id, index),
  );
}
