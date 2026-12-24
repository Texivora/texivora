import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  backgroundJobs,
  projectParts,
  providerBudgets,
  user,
} from '@texivora/database/schema';
import { and, eq } from 'drizzle-orm';
import { Effect } from 'effect';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import {
  dispatchSampleJobs,
  runAdaptiveSampleJob,
  runSampleJobItem,
} from '../src/private/sample-jobs';
import { createServices } from '../src/private/services';
import { Actor } from '../src/services/actor';
import { Jobs } from '../src/services/jobs';
import { createCollections, createManagement, createProjects } from './helpers';
import { sampleReply } from './sample-reply';

const runtime = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("test"); } }',
    compatibilityDate: '2026-11-30',
    d1Databases: ['DB'],
  }),
);
const binding = await runtime.getD1Database('DB');
const { db } = createDatabase(binding);

beforeAll(async () => {
  const directory = new URL('../../database/d1-migrations/', import.meta.url);

  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    for (const statement of (
      await readFile(new URL(filename, directory), 'utf8')
    )
      .split('--> statement-breakpoint')
      .map((value) => value.trim())
      .filter(Boolean)) {
      await binding.prepare(statement).run();
    }
  }
});

afterAll(() => runtime.dispose());

describe('durable notification controls', () => {
  it('isolates actors, persists pause/resume/clear, stops in-flight writes and retries control delivery', async () => {
    const owner = crypto.randomUUID();
    const designer = crypto.randomUUID();
    const stranger = crypto.randomUUID();
    await db.insert(user).values(
      [owner, designer, stranger].map((id) => ({
        id,
        email: `${id}@example.test`,
        name: 'Jobs test',
      })),
    );
    const workspace = await createManagement(db, owner).saveWorkspace({
      name: 'Workspace',
    });
    const project = await createProjects(db, owner).createProject(
      workspace.id,
      { name: 'Project', description: '', start: 'web-app-with-backend' },
    );
    await db.insert(applicationGrants).values({
      applicationId: project.id,
      userId: designer,
      role: 'designer',
    });
    const [backend] = await db
      .select()
      .from(projectParts)
      .where(
        and(
          eq(projectParts.applicationId, project.id),
          eq(projectParts.kind, 'backend'),
        ),
      );
    const field = crypto.randomUUID();
    const collections = createCollections(db, designer);
    const collection = await collections.createCollection(
      project.id,
      backend!.id,
      {
        name: 'Examples',
        fields: [{ id: field, name: 'Title', type: 'text' }],
      },
    );
    const sendEvent = vi.fn().mockResolvedValue(undefined);
    const terminate = vi.fn().mockResolvedValue(undefined);
    const status = vi.fn().mockResolvedValue({ status: 'running' });
    const environment = {
      DB: binding,
      WORKSPACE_IMAGES: {} as R2Bucket,
      BETTER_AUTH_SECRET: 'test-secret-for-notification-controls',
      BETTER_AUTH_URL: 'http://localhost:3000',
      OPENROUTER_API_KEY: 'test-key',
      SAMPLE_JOBS: {
        create: vi.fn().mockResolvedValue({}),
        get: vi.fn().mockResolvedValue({
          status,
          sendEvent,
          terminate,
        }),
      },
    };
    const execution = {
      id: crypto.randomUUID(),
      headers: new Headers(),
      logger: {
        diagnostic: () => undefined,
        domainsUnavailable: () => undefined,
      },
    };

    function jobs(actorId: string) {
      return {
        start: (input: Parameters<Jobs['Service']['enqueue']>[0]) =>
          Effect.runPromise(
            Jobs.use((service) => service.enqueue(input)).pipe(
              Effect.provideService(Actor, {
                id: actorId,
                name: '',
                email: '',
              }),
              Effect.provide(createServices(environment, execution)),
            ),
          ),
        control: (input: Parameters<Jobs['Service']['control']>[0]) =>
          Effect.runPromise(
            Jobs.use((service) => service.control(input)).pipe(
              Effect.provideService(Actor, {
                id: actorId,
                name: '',
                email: '',
              }),
              Effect.provide(createServices(environment, execution)),
            ),
          ),
        list: () =>
          Effect.runPromise(
            Jobs.use((service) => service.list()).pipe(
              Effect.provideService(Actor, {
                id: actorId,
                name: '',
                email: '',
              }),
              Effect.provide(createServices(environment, execution)),
            ),
          ),
      };
    }

    const input = {
      id: crypto.randomUUID(),
      projectId: project.id,
      partId: backend!.id,
      collectionId: collection.id,
      count: 2,
      prompt: '',
    };
    await jobs(designer).start(input);
    await expect(
      jobs(stranger).control({ id: input.id, action: 'pause' }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      jobs(owner).control({ id: input.id, action: 'clear' }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await jobs(designer).control({ id: input.id, action: 'pause' });
    expect(await jobs(designer).list()).toMatchObject([{ command: 'paused' }]);
    await expect(
      jobs(designer).control({ id: input.id, action: 'clear' }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    const state = {
      cooldownUntil: 0,
      pending: [0, 1].map((index) => ({ index, attempts: 0, readyAt: 0 })),
    };
    expect(
      await runAdaptiveSampleJob(environment, input.id, state),
    ).toMatchObject({ paused: true, pending: state.pending });
    await jobs(designer).control({ id: input.id, action: 'resume' });
    expect(sendEvent).toHaveBeenCalledWith({
      type: 'sample-control',
      payload: {},
    });
    const now = Date.now();
    await db.insert(providerBudgets).values({
      id: 'openrouter:free',
      remaining: 1000,
      day: Math.floor(now / 86400000) * 86400000,
      checkedAt: now,
      observedAt: now,
    });
    let release: ((response: Response) => void) | undefined;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const before = (
      await collections.listItems(
        project.id,
        backend!.id,
        collection.id,
        'development',
      )
    ).total;

    try {
      const work = Promise.allSettled([
        runSampleJobItem(environment, input.id, 0),
      ]);
      await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1), {
        timeout: 10000,
      });
      await jobs(designer).control({ id: input.id, action: 'stop' });
      expect(terminate).toHaveBeenCalledTimes(1);
      release!(sampleReply([{ [field]: 'Must not be saved after stop' }]));
      expect((await work)[0]!.status).toBe('rejected');
      expect(
        (
          await collections.listItems(
            project.id,
            backend!.id,
            collection.id,
            'development',
          )
        ).total,
      ).toBe(before);
      expect(
        await runAdaptiveSampleJob(environment, input.id, state),
      ).toMatchObject({ stopped: true, pending: [] });
      await jobs(designer).control({ id: input.id, action: 'clear' });
      expect((await jobs(designer).list())[0]!.dismissedAt).toEqual(
        expect.any(Number),
      );
      const active = { ...input, id: crypto.randomUUID() };
      await jobs(designer).start(active);
      await expect(
        jobs(designer).control({ id: active.id, action: 'clear' }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      expect(
        (await jobs(designer).list()).find((job) => job.id === active.id),
      ).toMatchObject({ command: 'active', dismissedAt: null });
      expect(terminate).toHaveBeenCalledTimes(1);
      await jobs(designer).control({ id: active.id, action: 'pause' });
      sendEvent.mockRejectedValueOnce(new Error('Temporary delivery outage'));
      await jobs(designer).control({ id: active.id, action: 'resume' });
      expect(
        await db
          .select()
          .from(backgroundJobs)
          .where(eq(backgroundJobs.id, active.id)),
      ).toMatchObject([{ command: 'active', controlSynced: false }]);
      await dispatchSampleJobs(environment);
      expect(
        await db
          .select()
          .from(backgroundJobs)
          .where(eq(backgroundJobs.id, active.id)),
      ).toMatchObject([{ command: 'active', controlSynced: true }]);
      const [template] = await db
        .select()
        .from(backgroundJobs)
        .where(eq(backgroundJobs.id, active.id));
      const oldPaused = crypto.randomUUID();
      await db.insert(backgroundJobs).values({
        ...template!,
        id: oldPaused,
        status: 'running',
        command: 'paused',
        createdAt: 1,
        updatedAt: 1,
      });

      for (let batch = 0; batch < 30; batch++) {
        await db.insert(backgroundJobs).values(
          Array.from({ length: 4 }, (_, position) => ({
            ...template!,
            id: crypto.randomUUID(),
            status: 'completed' as const,
            command: 'active' as const,
            completed: 2,
            total: 2,
            dismissedAt: Date.now(),
            createdAt: Date.now() + 100 + batch * 4 + position,
          })),
        );
      }

      const history = await jobs(designer).list();
      expect(history.find((job) => job.id === oldPaused)?.command).toBe(
        'paused',
      );
      expect(history.filter((job) => job.status === 'completed')).toHaveLength(
        100,
      );

      for (const terminal of ['errored', 'terminated', 'complete']) {
        status.mockResolvedValue({ status: terminal });
        await dispatchSampleJobs(environment);
        const [reconciled] = await db
          .select()
          .from(backgroundJobs)
          .where(eq(backgroundJobs.id, oldPaused));
        expect(reconciled).toMatchObject({ status: 'failed', completed: 0 });

        if (terminal !== 'complete') {
          await db
            .update(backgroundJobs)
            .set({ status: 'running' })
            .where(eq(backgroundJobs.id, oldPaused));
        }
      }

      await db
        .update(backgroundJobs)
        .set({ status: 'running' })
        .where(eq(backgroundJobs.id, oldPaused));
      status.mockRejectedValue(new Error('Temporary status lookup failure'));
      await dispatchSampleJobs(environment);
      expect(
        (
          await db
            .select()
            .from(backgroundJobs)
            .where(eq(backgroundJobs.id, oldPaused))
        )[0]?.status,
      ).toBe('running');
      expect(
        (
          await collections.listItems(
            project.id,
            backend!.id,
            collection.id,
            'development',
          )
        ).total,
      ).toBe(before);
      // Exercise one real scheduling invocation from a 100-item job, including
      // authorization, quota refresh/reservation, item writes and progress.
      const now = Date.now();
      await db.update(providerBudgets).set({
        rpm: 1000,
        remaining: 1000,
        observedAt: now,
        checkedAt: now,
        blockedUntil: 0,
        day: Math.floor(now / 86400000) * 86400000,
      });
      fetch.mockImplementation(async () =>
        sampleReply([{ [field]: 'Completed sample' }]),
      );
      const large = { ...input, id: crypto.randomUUID(), count: 100 };
      await jobs(designer).start(large);
      const queries = vi.spyOn(binding, 'prepare');

      try {
        const checkpoint = await runAdaptiveSampleJob(environment, large.id, {
          cooldownUntil: 0,
          pending: Array.from({ length: 100 }, (_, index) => ({
            index,
            attempts: 0,
            readyAt: 0,
          })),
        });
        expect(checkpoint.pending).toHaveLength(80);
        expect(queries.mock.calls.length).toBeLessThan(1000);
        expect(
          (
            await db
              .select()
              .from(backgroundJobs)
              .where(eq(backgroundJobs.id, large.id))
          )[0],
        ).toMatchObject({ completed: 20, status: 'running' });
      } finally {
        queries.mockRestore();
      }
    } finally {
      fetch.mockRestore();
    }
  }, 60000);
});
