import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  applicationGrants,
  auditEvents,
  backgroundJobs,
  collectionItems,
  projectAssets,
  projectCollections,
  projectParts,
  providerBudgets,
  providerReservations,
  user,
} from '@texivora/database/schema';
import type { ProjectRole } from '@texivora/kernel';
import { and, eq } from 'drizzle-orm';
import { Effect } from 'effect';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vite-plus/test';
import {
  dispatchSampleJobs,
  failSampleJob,
  failSampleJobItem,
  runAdaptiveSampleJob,
  runSampleJobBatch,
  runSampleJobItem,
} from '../src/private/sample-jobs';
import { createServices } from '../src/private/services';
import { Actor } from '../src/services/actor';
import { Jobs } from '../src/services/jobs';
import {
  createCollections,
  createManagement,
  createProjects,
  createRoles,
  createSharing,
} from './helpers';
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
beforeEach(async () => {
  await db.delete(providerReservations);
  await db
    .insert(providerBudgets)
    .values({
      id: 'openrouter:free',
      remaining: 1000,
      day: Math.floor(Date.now() / 86400000) * 86400000,
      checkedAt: Date.now(),
      observedAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: providerBudgets.id,
      set: {
        remaining: 1000,
        day: Math.floor(Date.now() / 86400000) * 86400000,
        checkedAt: Date.now(),
        observedAt: Date.now(),
        blockedUntil: 0,
        refreshLease: 0,
        rpm: 20,
      },
    });
});

afterAll(() => runtime.dispose());

const titleField = crypto.randomUUID();
const bodyField = crypto.randomUUID();
const coverField = crypto.randomUUID();
const linkField = crypto.randomUUID();
const oneField = [{ id: titleField, name: 'Title', type: 'text' }];
const postFields = [
  { id: titleField, name: 'Title', type: 'text', required: true },
  { id: bodyField, name: 'Body', type: 'long-text' },
  { id: coverField, name: 'Cover', type: 'image' },
  { id: linkField, name: 'Read more', type: 'link' },
];

/**
 * A project with a Backend part, shared with a designer, an editor and a
 * viewer, and an owner of another workspace.
 */
async function fixture() {
  const ids = {
    owner: crypto.randomUUID(),
    designer: crypto.randomUUID(),
    editor: crypto.randomUUID(),
    viewer: crypto.randomUUID(),
    stranger: crypto.randomUUID(),
  };
  await db.insert(user).values(
    Object.values(ids).map((id) => ({
      id,
      email: `${id}@example.test`,
      name: 'Collections test',
    })),
  );
  const workspace = await createManagement(db, ids.owner).saveWorkspace({
    name: 'Content',
  });
  await createManagement(db, ids.stranger).saveWorkspace({ name: 'Other' });
  const project = await createProjects(db, ids.owner).createProject(
    workspace.id,
    { name: 'Blog', description: '', start: 'web-app-with-backend' },
  );
  const roles: ProjectRole[] = ['designer', 'editor', 'viewer'];
  await db.insert(applicationGrants).values(
    roles.map((role) => ({
      applicationId: project.id,
      userId: ids[role],
      role,
    })),
  );
  const [backend] = await db
    .select({ id: projectParts.id })
    .from(projectParts)
    .where(
      and(
        eq(projectParts.applicationId, project.id),
        eq(projectParts.kind, 'backend'),
      ),
    );
  const as = (role: keyof typeof ids) => createCollections(db, ids[role]);
  const posts = await as('owner').createCollection(project.id, backend!.id, {
    name: 'Posts',
    fields: postFields,
  });

  return { ids, workspace, project, partId: backend!.id, posts, as };
}

/** An item's draft as stored, with the values of removed fields. */
async function storedDraft(itemId: string) {
  const [row] = await db
    .select({ draft: collectionItems.draft })
    .from(collectionItems)
    .where(eq(collectionItems.id, itemId));

  return JSON.parse(row!.draft);
}

describe('collections', () => {
  it('persists background work without a browser, isolates notifications and replays batches without duplicates', async () => {
    const { ids, workspace, project, partId, posts, as } = await fixture();
    const dispatch = vi
      .fn()
      .mockRejectedValue(new Error('Temporary dispatcher outage'));
    const environment = {
      DB: binding,
      WORKSPACE_IMAGES: {} as R2Bucket,
      BETTER_AUTH_SECRET: 'test-secret-for-collection-generation',
      BETTER_AUTH_URL: 'http://localhost:3000',
      OPENROUTER_API_KEY: 'test-sample-key',
      SAMPLE_JOBS: { create: dispatch, get: vi.fn() },
    };
    const execution = {
      id: crypto.randomUUID(),
      headers: new Headers(),
      logger: {
        diagnostic: () => undefined,
        domainsUnavailable: () => undefined,
      },
    };

    function jobsFor(actorId: string) {
      return {
        enqueue: (input: Parameters<Jobs['Service']['enqueue']>[0]) =>
          Effect.runPromise(
            Jobs.use((jobs) => jobs.enqueue(input)).pipe(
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
            Jobs.use((jobs) => jobs.list()).pipe(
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
      partId,
      collectionId: posts.id,
      count: 6,
      prompt: 'Fictional products',
    };
    await expect(jobsFor(ids.stranger).enqueue(input)).rejects.toMatchObject({
      code: 'access_denied',
    });
    expect(dispatch).not.toHaveBeenCalled();
    await jobsFor(ids.designer).enqueue(input);
    await jobsFor(ids.designer).enqueue(input);
    expect(await jobsFor(ids.owner).list()).toEqual([]);
    expect(await jobsFor(ids.stranger).list()).toEqual([]);
    expect(await jobsFor(ids.designer).list()).toMatchObject([
      { id: input.id, status: 'queued', total: 6, workspaceId: workspace.id },
    ]);
    expect((await jobsFor(ids.designer).list())[0]).not.toHaveProperty(
      'prompt',
    );
    dispatch.mockResolvedValue({ id: input.id });
    await dispatchSampleJobs(environment);
    expect(dispatch).toHaveBeenLastCalledWith({
      id: input.id,
      params: { jobId: input.id, count: 6 },
    });
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      sampleReply(
        Array.from({ length: 5 }, (_, index) => ({
          [titleField]: `Sample ${index}`,
          [bodyField]: `Description ${index}`,
        })),
      ),
    );

    try {
      const before = (
        await as('designer').listItems(
          project.id,
          partId,
          posts.id,
          'development',
        )
      ).total;
      await runSampleJobBatch(environment, input.id, 0);
      await runSampleJobBatch(environment, input.id, 0);
      expect(request).toHaveBeenCalledTimes(1);
      expect(
        (
          await as('designer').listItems(
            project.id,
            partId,
            posts.id,
            'development',
          )
        ).total,
      ).toBe(before + 5);
      expect(await jobsFor(ids.designer).list()).toMatchObject([
        { completed: 5, status: 'running' },
      ]);
      request.mockImplementation(async () =>
        sampleReply([
          { [titleField]: 'Last sample', [bodyField]: 'Last description' },
        ]),
      );
      await runSampleJobBatch(environment, input.id, 5);
      await runSampleJobBatch(environment, input.id, 5);
      await failSampleJob(environment, input.id);
      expect(await jobsFor(ids.designer).list()).toMatchObject([
        { completed: 6, status: 'completed' },
      ]);
      expect(
        (await as('designer').listItems(project.id, partId, posts.id, 'live'))
          .total,
      ).toBe(0);

      const parallel = { ...input, id: crypto.randomUUID(), count: 3 };
      await jobsFor(ids.owner).enqueue(parallel);
      const pending: Array<{
        resolve: (response: Response) => void;
        reject: (error: Error) => void;
      }> = [];
      request.mockImplementation(
        () =>
          new Promise<Response>((resolve, reject) =>
            pending.push({ resolve, reject }),
          ),
      );
      const work = [];

      for (let index = 0; index < 3; index++) {
        const item = runSampleJobItem(environment, parallel.id, index);
        work.push(item);
        // Start all three requests before resolving any, in a known order.
        await Promise.race([
          item,
          vi.waitFor(() => expect(pending).toHaveLength(index + 1), {
            timeout: 10000,
          }),
        ]);
      }

      const settled = Promise.allSettled(work);
      pending[2]!.resolve(
        sampleReply([
          {
            [titleField]: 'Finished first',
            [bodyField]: 'Third requested item',
          },
        ]),
      );
      await work[2];
      expect(await jobsFor(ids.owner).list()).toMatchObject([
        { completed: 1, states: { '2': 'completed' } },
      ]);
      pending[1]!.reject(new Error('Provider unavailable'));
      pending[0]!.resolve(
        sampleReply([
          {
            [titleField]: 'Finished second',
            [bodyField]: 'First requested item',
          },
        ]),
      );
      await settled;
      await failSampleJobItem(environment, parallel.id, 1);
      await failSampleJob(environment, parallel.id);
      expect(await jobsFor(ids.owner).list()).toMatchObject([
        {
          completed: 2,
          status: 'failed',
          states: { '0': 'completed', '1': 'failed', '2': 'completed' },
        },
      ]);
      await runSampleJobItem(environment, parallel.id, 2);
      expect(request).toHaveBeenCalledTimes(5);

      const limited = { ...input, id: crypto.randomUUID(), count: 1 };
      await jobsFor(ids.owner).enqueue(limited);
      request.mockResolvedValueOnce(
        new Response('private provider detail', {
          status: 429,
          headers: { 'retry-after': '1' },
        }),
      );
      await expect(
        runSampleJobItem(environment, limited.id, 0),
      ).rejects.toMatchObject({ cause: { retryAfterMs: 1000 } });
      request.mockImplementation(async () =>
        sampleReply([
          { [titleField]: 'Recovered', [bodyField]: 'After rate limit' },
        ]),
      );
      const resumed = await runAdaptiveSampleJob(environment, limited.id, {
        concurrency: 1,
        successes: 0,
        cooldownUntil: 0,
        pending: [{ index: 0, attempts: 1, readyAt: 0 }],
      });
      expect(resumed.pending).toEqual([]);
      expect(
        (await jobsFor(ids.owner).list()).find((job) => job.id === limited.id),
      ).toMatchObject({ status: 'completed', completed: 1 });

      const replayed = await runAdaptiveSampleJob(environment, parallel.id, {
        concurrency: 2,
        successes: 0,
        cooldownUntil: 0,
        pending: [0, 1, 2].map((index) => ({ index, attempts: 0, readyAt: 0 })),
      });
      expect(replayed.pending).toEqual([]);
      expect(request).toHaveBeenCalledTimes(7);

      const thirty = { ...input, id: crypto.randomUUID(), count: 30 };
      await jobsFor(ids.owner).enqueue(thirty);
      request.mockImplementation(async () =>
        sampleReply([
          {
            [titleField]: 'Same generated title',
            [bodyField]: 'Independent item',
          },
        ]),
      );

      for (let start = 0; start < 30; start += 4) {
        // Advance the shared request window without waiting a real minute.
        await db
          .update(providerReservations)
          .set({ createdAt: Date.now() - 60001 });
        await Promise.all(
          Array.from({ length: Math.min(4, 30 - start) }, (_, lane) =>
            runSampleJobItem(environment, thirty.id, start + lane),
          ),
        );
      }

      expect(
        (await jobsFor(ids.owner).list()).find((job) => job.id === thirty.id),
      ).toMatchObject({ completed: 30, total: 30, status: 'completed' });
      expect(request).toHaveBeenCalledTimes(37);

      const revoked = { ...input, id: crypto.randomUUID() };
      await jobsFor(ids.designer).enqueue(revoked);
      await db
        .delete(applicationGrants)
        .where(
          and(
            eq(applicationGrants.applicationId, project.id),
            eq(applicationGrants.userId, ids.designer),
          ),
        );
      await expect(
        runSampleJobBatch(environment, revoked.id, 0),
      ).rejects.toBeDefined();
      expect(request).toHaveBeenCalledTimes(37);
      expect(await jobsFor(ids.designer).list()).toEqual([]);
      await failSampleJob(environment, revoked.id);
      expect(
        await db
          .select()
          .from(backgroundJobs)
          .where(eq(backgroundJobs.id, revoked.id)),
      ).toMatchObject([{ status: 'failed', completed: 0 }]);
      const burst = { ...input, id: crypto.randomUUID(), count: 3 };
      await jobsFor(ids.owner).enqueue(burst);
      const releases: Array<(response: Response) => void> = [];
      request.mockImplementation(
        () => new Promise<Response>((resolve) => releases.push(resolve)),
      );
      const burstWork = runAdaptiveSampleJob(environment, burst.id, {
        concurrency: 0,
        successes: 0,
        cooldownUntil: 0,
        pending: [0, 1, 2].map((index) => ({ index, attempts: 0, readyAt: 0 })),
      });
      await vi.waitFor(() => expect(releases).toHaveLength(3), {
        timeout: 10000,
      });
      expect(
        (await jobsFor(ids.owner).list()).find((job) => job.id === burst.id),
      ).toMatchObject({ completed: 0 });
      releases.forEach((resolve) =>
        resolve(
          sampleReply([
            {
              [titleField]: 'Parallel',
              [bodyField]: 'No request waited for another result',
            },
          ]),
        ),
      );
      expect((await burstWork).pending).toEqual([]);
      expect(
        (await jobsFor(ids.owner).list()).find((job) => job.id === burst.id),
      ).toMatchObject({ completed: 3, status: 'completed' });
    } finally {
      request.mockRestore();
    }
  }, 60000);

  it('rejects collections without generatable fields before quota reservation or network requests', async () => {
    const { project, partId, as } = await fixture();
    const collection = await as('owner').createCollection(project.id, partId, {
      name: 'Images',
      fields: [{ id: crypto.randomUUID(), name: 'Image', type: 'image' }],
    });
    const before = await db.select().from(providerReservations);
    const request = vi.spyOn(globalThis, 'fetch');

    try {
      await expect(
        as('designer').addSampleItems(project.id, partId, collection.id, 1, {
          source: 'ai',
        }),
      ).rejects.toMatchObject({ code: 'sample_generation_failed' });
      expect(request).not.toHaveBeenCalled();
      expect(await db.select().from(providerReservations)).toEqual(before);
    } finally {
      request.mockRestore();
    }
  });

  it('authorizes AI generation before contacting the provider and stores only valid development rows', async () => {
    const { project, partId, posts, as } = await fixture();
    const request = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      sampleReply([
        {
          [titleField]: 'Camp lantern',
          [bodyField]: 'A fictional trail light.',
        },
      ]),
    );

    try {
      for (const role of ['editor', 'viewer', 'stranger'] as const) {
        await expect(
          as(role).addSampleItems(project.id, partId, posts.id, 1, {
            source: 'ai',
          }),
        ).rejects.toMatchObject({ code: 'access_denied' });
      }

      expect(request).not.toHaveBeenCalled();
      await as('designer').addSampleItems(project.id, partId, posts.id, 1, {
        source: 'ai',
      });
      expect(request).toHaveBeenCalledTimes(1);
      expect(
        (
          await as('designer').listItems(
            project.id,
            partId,
            posts.id,
            'development',
          )
        ).total,
      ).toBe(4);
      expect(
        (await as('designer').listItems(project.id, partId, posts.id, 'live'))
          .total,
      ).toBe(0);
      request.mockResolvedValue(Response.json({ choices: [] }));
      await expect(
        as('designer').addSampleItems(project.id, partId, posts.id, 1, {
          source: 'ai',
        }),
      ).rejects.toMatchObject({ code: 'sample_generation_failed' });
      expect(
        (
          await as('designer').listItems(
            project.id,
            partId,
            posts.id,
            'development',
          )
        ).total,
      ).toBe(4);
    } finally {
      request.mockRestore();
    }
  });

  it('refuses generated rows when collection fields change during the request', async () => {
    const { project, partId, posts, as } = await fixture();
    const request = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => {
        await as('owner').saveCollection(project.id, partId, posts.id, 1, {
          name: 'Posts',
          fields: oneField,
        });

        return sampleReply([
          { [titleField]: 'Camp lantern', [bodyField]: 'Fictional' },
        ]);
      });

    try {
      await expect(
        as('designer').addSampleItems(project.id, partId, posts.id, 1, {
          source: 'ai',
        }),
      ).rejects.toMatchObject({ code: 'collection_conflict' });
      expect(
        (
          await as('designer').listItems(
            project.id,
            partId,
            posts.id,
            'development',
          )
        ).total,
      ).toBe(3);
    } finally {
      request.mockRestore();
    }
  });

  it('gives a collection an address from its name, unless one is chosen', async () => {
    const { project, partId, posts, as } = await fixture();
    const owner = as('owner');

    expect(posts).toMatchObject({ name: 'Posts', slug: 'posts', revision: 1 });
    expect(
      await owner.createCollection(project.id, partId, {
        name: 'Posts',
        fields: oneField,
      }),
    ).toMatchObject({ slug: 'posts-2' });
    await expect(
      owner.createCollection(project.id, partId, {
        name: 'Articles',
        slug: 'posts',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'collection_slug_taken' });
    expect(
      (await owner.listCollections(project.id, partId))
        .map((collection) => collection.slug)
        .sort(),
    ).toEqual(['posts', 'posts-2']);
  });

  it('lets owners and designers change fields, and everyone shared read them', async () => {
    const { project, partId, posts, as } = await fixture();
    const saved = await as('designer').saveCollection(
      project.id,
      partId,
      posts.id,
      1,
      { name: 'Articles', fields: postFields.slice(0, 2) },
    );

    expect(saved).toMatchObject({
      name: 'Articles',
      slug: 'posts',
      revision: 2,
    });
    await expect(
      as('owner').saveCollection(project.id, partId, posts.id, 1, {
        name: 'Stale',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'collection_conflict' });

    for (const role of ['editor', 'viewer'] as const) {
      await expect(
        as(role).saveCollection(project.id, partId, posts.id, 2, {
          name: 'Taken over',
          fields: oneField,
        }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      await expect(
        as(role).createCollection(project.id, partId, {
          name: 'Mine',
          fields: oneField,
        }),
      ).rejects.toMatchObject({ code: 'access_denied' });
      expect(
        await as(role).getCollection(project.id, partId, posts.id),
      ).toMatchObject({ name: 'Articles', fields: postFields.slice(0, 2) });
    }

    await expect(
      as('stranger').listCollections(project.id, partId),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('refuses fields that do not fit, and collections outside the Backend part', async () => {
    const { project, partId, as } = await fixture();
    const owner = as('owner');

    await expect(
      owner.createCollection(project.id, partId, {
        name: 'Broken',
        fields: [{ id: titleField, name: 'Title', type: 'colour' }],
      }),
    ).rejects.toThrow();
    // The Web app's part has the project's ID.
    await expect(
      owner.createCollection(project.id, project.id, {
        name: 'Elsewhere',
        fields: oneField,
      }),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('closes collections while the Backend part is archived', async () => {
    const { ids, project, partId, as } = await fixture();
    await createProjects(db, ids.owner).archivePart(project.id, partId, 1);

    await expect(
      as('owner').listCollections(project.id, partId),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });
});

describe('items', () => {
  it('lets editors write, publish and delete items, with an audit for each', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Hello world' },
    });

    expect(item).toMatchObject({
      slug: 'hello-world',
      position: 0,
      revision: 1,
      draft: { [titleField]: 'Hello world' },
      published: null,
    });

    const saved = await editor.saveItem(
      project.id,
      partId,
      posts.id,
      'live',
      item.id,
      1,
      { values: { [titleField]: 'Hello again', [bodyField]: 'Body' } },
    );
    expect(saved).toMatchObject({ slug: 'hello-again', revision: 2 });

    const published = await editor.publishItem(
      project.id,
      partId,
      posts.id,
      item.id,
      2,
    );
    expect(published).toMatchObject({
      revision: 2,
      publishedRevision: 2,
      published: { [titleField]: 'Hello again', [bodyField]: 'Body' },
    });

    await editor.unpublishItem(project.id, partId, posts.id, item.id);
    await editor.deleteItem(project.id, partId, posts.id, 'live', item.id, 2);
    expect(
      await editor.listItems(project.id, partId, posts.id, 'live'),
    ).toEqual({
      items: [],
      total: 0,
      referenced: {},
    });
    expect(
      (
        await db
          .select({ operation: auditEvents.operation })
          .from(auditEvents)
          .where(eq(auditEvents.applicationId, project.id))
      ).map((event) => event.operation),
    ).toEqual(
      expect.arrayContaining([
        'collection.created',
        'item.created',
        'item.saved',
        'item.published',
        'item.unpublished',
        'item.deleted',
      ]),
    );
  });

  it('shows viewers only published items and their published values', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const draft = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Draft' },
      },
    );
    const live = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Live' },
    });
    await editor.publishItem(project.id, partId, posts.id, live.id, 1);
    await editor.saveItem(project.id, partId, posts.id, 'live', live.id, 1, {
      values: { [titleField]: 'Live, edited' },
    });
    const viewer = as('viewer');

    expect(
      (await viewer.listItems(project.id, partId, posts.id, 'live')).items,
    ).toEqual([
      expect.objectContaining({
        id: live.id,
        draft: null,
        published: { [titleField]: 'Live' },
      }),
    ]);
    // Viewers search what is published, not drafts.
    expect(
      await viewer.listItems(project.id, partId, posts.id, 'live', {
        search: 'edited',
      }),
    ).toEqual({ items: [], total: 0, referenced: {} });
    await expect(
      viewer.getItem(project.id, partId, posts.id, 'live', draft.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      viewer.createItem(project.id, partId, posts.id, 'live', { values: {} }),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      as('stranger').listItems(project.id, partId, posts.id, 'live'),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('keeps addresses apart, and a published item keeps its address', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const first = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Same' },
      },
    );
    const second = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Same' },
      },
    );
    const untitled = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: {},
      },
    );

    expect([first.slug, second.slug, untitled.slug]).toEqual([
      'same',
      'same-2',
      'item',
    ]);
    await expect(
      editor.saveItem(project.id, partId, posts.id, 'live', untitled.id, 1, {
        values: {},
        slug: 'same',
      }),
    ).rejects.toMatchObject({ code: 'item_slug_taken' });

    await editor.publishItem(project.id, partId, posts.id, first.id, 1);
    expect(
      await editor.saveItem(project.id, partId, posts.id, 'live', first.id, 1, {
        values: { [titleField]: 'Renamed' },
      }),
    ).toMatchObject({ slug: 'same' });
  });

  it('publishes only items with every required field filled in', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [bodyField]: 'No title yet' },
    });

    await expect(
      editor.publishItem(project.id, partId, posts.id, item.id, 1),
    ).rejects.toMatchObject({
      code: 'item_incomplete',
      details: { fields: ['Title'] },
    });
  });

  it('fills in dates when an item is created or first published, unless one was picked', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const madeOn = crypto.randomUUID();
    const publishedOn = crypto.randomUUID();
    const announcedOn = crypto.randomUUID();
    await as('owner').saveCollection(
      project.id,
      partId,
      posts.id,
      posts.revision,
      {
        name: 'Posts',
        fields: [
          ...postFields,
          { id: madeOn, name: 'Made on', type: 'date', autofill: 'created' },
          {
            id: publishedOn,
            name: 'Published on',
            type: 'date',
            // Publishing fills it in before it asks for required fields.
            required: true,
            autofill: 'published',
          },
          {
            id: announcedOn,
            name: 'Announced on',
            type: 'date',
            autofill: 'published',
          },
        ],
      },
    );
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'First' },
      today: '2026-03-04',
    });
    expect(item.draft).toMatchObject({ [madeOn]: '2026-03-04' });
    expect(item.draft).not.toHaveProperty(publishedOn);

    const published = await editor.publishItem(
      project.id,
      partId,
      posts.id,
      item.id,
      1,
      '2026-03-05',
    );
    expect(published.published).toMatchObject({ [publishedOn]: '2026-03-05' });
    expect(published.draft).toEqual(published.published);
    expect(published.publishedRevision).toBe(published.revision);

    // Later publishes keep the first date, and leave a cleared one empty.
    expect(published.published).toMatchObject({ [announcedOn]: '2026-03-05' });
    const cleared = await editor.saveItem(
      project.id,
      partId,
      posts.id,
      'live',
      item.id,
      published.revision,
      {
        values: { [titleField]: 'First', [publishedOn]: '2026-03-05' },
      },
    );
    const again = await editor.publishItem(
      project.id,
      partId,
      posts.id,
      item.id,
      cleared.revision,
      '2026-04-01',
    );
    expect(again.published).toMatchObject({ [publishedOn]: '2026-03-05' });
    expect(again.published).not.toHaveProperty(announcedOn);

    const picked = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Second', [madeOn]: '2020-01-01' },
        today: '2026-03-04',
      },
    );
    expect(picked.draft).toMatchObject({ [madeOn]: '2020-01-01' });
  });

  it('refuses stale revisions', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'One' },
    });
    await editor.saveItem(project.id, partId, posts.id, 'live', item.id, 1, {
      values: { [titleField]: 'Two' },
    });

    for (const write of [
      () =>
        editor.saveItem(project.id, partId, posts.id, 'live', item.id, 1, {
          values: { [titleField]: 'Lost' },
        }),
      () => editor.publishItem(project.id, partId, posts.id, item.id, 1),
      () => editor.deleteItem(project.id, partId, posts.id, 'live', item.id, 1),
    ]) {
      await expect(write()).rejects.toMatchObject({
        code: 'revision_conflict',
      });
    }
  });

  it('points only at images and pages of its own project', async () => {
    const { ids, project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const assetId = crypto.randomUUID();
    await db.insert(projectAssets).values({
      id: assetId,
      applicationId: project.id,
      key: `assets/${assetId}`,
      name: 'cover.png',
      contentType: 'image/png',
      size: 10,
      width: 1,
      height: 1,
      actorId: ids.owner,
    });

    // The starter Home page has the project's ID.
    expect(
      await editor.createItem(project.id, partId, posts.id, 'live', {
        values: {
          [titleField]: 'Linked',
          [coverField]: assetId,
          [linkField]: { type: 'navigate', pageId: project.id },
        },
      }),
    ).toMatchObject({ draft: { [coverField]: assetId } });

    for (const values of [
      { [coverField]: crypto.randomUUID() },
      { [linkField]: { type: 'navigate', pageId: crypto.randomUUID() } },
    ]) {
      await expect(
        editor.createItem(project.id, partId, posts.id, 'live', { values }),
      ).rejects.toMatchObject({ code: 'item_reference_missing' });
    }
  });

  it('reads values of removed fields as empty, and keeps them when items are saved', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Kept', [bodyField]: 'Retired' },
    });
    const saved = await as('owner').saveCollection(
      project.id,
      partId,
      posts.id,
      1,
      { name: 'Posts', fields: [postFields[0]] },
    );

    expect(saved.retiredFields).toEqual([
      expect.objectContaining({
        field: expect.objectContaining({ id: bodyField, name: 'Body' }),
        erasedAt: null,
      }),
      expect.objectContaining({
        field: expect.objectContaining({ id: coverField }),
      }),
      expect.objectContaining({
        field: expect.objectContaining({ id: linkField }),
      }),
    ]);
    expect(
      await editor.getItem(project.id, partId, posts.id, 'live', item.id),
    ).toMatchObject({ draft: { [titleField]: 'Kept' } });

    // A value sent for a removed field is ignored; the stored one stays.
    await editor.saveItem(project.id, partId, posts.id, 'live', item.id, 1, {
      values: { [titleField]: 'Saved', [bodyField]: 'Sent' },
    });
    expect(await storedDraft(item.id)).toEqual({
      [titleField]: 'Saved',
      [bodyField]: 'Retired',
    });

    // Listing the field again restores it with its values.
    await as('designer').saveCollection(project.id, partId, posts.id, 2, {
      name: 'Posts',
      fields: [postFields[0], postFields[1]],
    });
    expect(
      await editor.getItem(project.id, partId, posts.id, 'live', item.id),
    ).toMatchObject({
      draft: { [titleField]: 'Saved', [bodyField]: 'Retired' },
    });
  });

  it('keeps the published values of removed fields when an item is published again', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'First', [bodyField]: 'Published body' },
    });
    await editor.publishItem(project.id, partId, posts.id, item.id, 1);
    await as('owner').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: [postFields[0]],
    });
    await editor.saveItem(project.id, partId, posts.id, 'live', item.id, 1, {
      values: { [titleField]: 'Second' },
    });
    await editor.publishItem(project.id, partId, posts.id, item.id, 2);
    const [row] = await db
      .select({ published: collectionItems.published })
      .from(collectionItems)
      .where(eq(collectionItems.id, item.id));

    expect(JSON.parse(row!.published!)).toEqual({
      [titleField]: 'Second',
      [bodyField]: 'Published body',
    });
  });

  it('reorders items only with every item listed once', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const [a, b, c] = await Promise.all(
      ['A', 'B', 'C'].map((title) =>
        editor.createItem(project.id, partId, posts.id, 'live', {
          values: { [titleField]: title },
        }),
      ),
    );

    await editor.reorderItems(project.id, partId, posts.id, 'live', [
      c!.id,
      a!.id,
      b!.id,
    ]);
    expect(
      (await editor.listItems(project.id, partId, posts.id, 'live')).items.map(
        (item) => item.id,
      ),
    ).toEqual([c!.id, a!.id, b!.id]);

    for (const order of [
      [a!.id, b!.id],
      [a!.id, a!.id, b!.id],
    ]) {
      await expect(
        editor.reorderItems(project.id, partId, posts.id, 'live', order),
      ).rejects.toMatchObject({ code: 'collection_conflict' });
    }
  });

  it('searches, sorts and pages items on the server', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');

    for (const [title, body] of [
      ['banana', 'yellow'],
      ['Apple', 'red 100%'],
      ['cherry', ''],
    ] as const) {
      await editor.createItem(project.id, partId, posts.id, 'live', {
        values: { [titleField]: title, [bodyField]: body },
      });
    }

    await editor.createItem(project.id, partId, posts.id, 'live', {
      values: {},
    });
    const titles = async (query: Parameters<typeof editor.listItems>[4]) =>
      (
        await editor.listItems(project.id, partId, posts.id, 'live', query)
      ).items.map((item) => item.draft?.[titleField] ?? null);

    expect(await titles({ sort: titleField })).toEqual([
      'Apple',
      'banana',
      'cherry',
      null,
    ]);
    expect(await titles({ sort: titleField, direction: 'desc' })).toEqual([
      'cherry',
      'banana',
      'Apple',
      null,
    ]);
    expect(await titles({ search: 'YELL' })).toEqual(['banana']);
    // Wildcards are searched for as written.
    expect(await titles({ search: '0%' })).toEqual(['Apple']);
    expect(await titles({ search: '_' })).toEqual([]);
    expect(
      await editor.listItems(project.id, partId, posts.id, 'live', {
        sort: titleField,
        page: 2,
        pageSize: 3,
      }),
    ).toMatchObject({ total: 4, items: [{ draft: {} }] });
    // Longer than the 50 bytes D1 allows a LIKE pattern.
    expect(await titles({ search: 'y'.repeat(200) })).toEqual([]);
  });

  it('searches and sorts by values as their fields read them', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');

    for (const title of ['First', 'Second']) {
      await editor.createItem(project.id, partId, posts.id, 'live', {
        values: { [titleField]: title, [bodyField]: '12 apples' },
      });
    }

    // Body becomes a number: its old text reads, searches and sorts as empty.
    await as('designer').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: postFields.map((field) =>
        field.id === bodyField ? { ...field, type: 'number' } : field,
      ),
    });
    await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Third', [bodyField]: 7 },
    });
    const titles = async (query: Parameters<typeof editor.listItems>[4]) =>
      (
        await editor.listItems(project.id, partId, posts.id, 'live', query)
      ).items.map((item) => item.draft?.[titleField]);

    expect(await titles({ search: 'apples' })).toEqual([]);
    expect(await titles({ search: '7' })).toEqual(['Third']);
    expect((await titles({ sort: bodyField }))[0]).toBe('Third');
    expect((await titles({ sort: bodyField, direction: 'desc' }))[0]).toBe(
      'Third',
    );
  });

  it('filters items by their values on the server', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');

    await as('designer').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: postFields.map((field) =>
        field.id === bodyField ? { ...field, type: 'number' } : field,
      ),
    });

    for (const [title, body] of [
      ['banana', 3],
      ['Apple', 12],
      ['cherry', undefined],
    ] as const) {
      await editor.createItem(project.id, partId, posts.id, 'live', {
        values: { [titleField]: title, [bodyField]: body },
      });
    }

    const titles = async (
      filters: NonNullable<Parameters<typeof editor.listItems>[4]>['filters'],
    ) =>
      (
        await editor.listItems(project.id, partId, posts.id, 'live', {
          filters,
          sort: titleField,
        })
      ).items.map((item) => item.draft?.[titleField]);

    expect(
      await titles([{ field: titleField, operator: 'contains', value: 'AN' }]),
    ).toEqual(['banana']);
    expect(
      await titles([{ field: titleField, operator: 'is', value: 'apple' }]),
    ).toEqual(['Apple']);
    expect(
      await titles([{ field: bodyField, operator: 'isNot', value: '3' }]),
    ).toEqual(['Apple', 'cherry']);
    expect(
      await titles([{ field: bodyField, operator: 'greater', value: '5' }]),
    ).toEqual(['Apple']);
    expect(await titles([{ field: bodyField, operator: 'empty' }])).toEqual([
      'cherry',
    ]);
    expect(
      await titles([
        { field: bodyField, operator: 'notEmpty' },
        { field: bodyField, operator: 'less', value: '10' },
      ]),
    ).toEqual(['banana']);
    // Half-written filters, and those on fields that are gone, show all.
    expect(
      await titles([
        { field: bodyField, operator: 'less' },
        { field: bodyField, operator: 'less', value: 'many' },
        { field: crypto.randomUUID(), operator: 'empty' },
      ]),
    ).toEqual(['Apple', 'banana', 'cherry']);
  });

  it('reads a collection saved without fields', async () => {
    const { project, partId, posts, as } = await fixture();
    await db
      .update(projectCollections)
      .set({ fields: '[]' })
      .where(eq(projectCollections.id, posts.id));

    expect(await as('viewer').listCollections(project.id, partId)).toEqual([
      expect.objectContaining({ id: posts.id, fields: [] }),
    ]);
  });

  it('deletes several items at once, or none when one is gone', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const [a, b, c] = await Promise.all(
      ['A', 'B', 'C'].map((title) =>
        editor.createItem(project.id, partId, posts.id, 'live', {
          values: { [titleField]: title },
        }),
      ),
    );

    await expect(
      as('viewer').deleteItems(project.id, partId, posts.id, 'live', [a!.id]),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await editor.deleteItems(project.id, partId, posts.id, 'live', [
      a!.id,
      b!.id,
    ]);
    await expect(
      editor.deleteItems(project.id, partId, posts.id, 'live', [b!.id, c!.id]),
    ).rejects.toMatchObject({ code: 'collection_conflict' });
    expect(
      (await editor.listItems(project.id, partId, posts.id, 'live')).items.map(
        (item) => item.id,
      ),
    ).toEqual([c!.id]);
    expect(
      await db
        .select({ operation: auditEvents.operation })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, project.id),
            eq(auditEvents.operation, 'items.deleted'),
          ),
        ),
    ).toHaveLength(1);
  });

  it('hides the items of a deleted collection', async () => {
    const { project, partId, posts, as } = await fixture();
    await as('editor').createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Gone' },
    });
    await as('designer').deleteCollection(project.id, partId, posts.id, 1);

    await expect(
      as('editor').listItems(project.id, partId, posts.id, 'live'),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(await as('owner').listCollections(project.id, partId)).toEqual([]);
  });
});

describe('development and live data', () => {
  const slugs = (list: { items: { slug: string }[] }) =>
    list.items.map((item) => item.slug);

  it('starts a collection with sample development items and no live ones', async () => {
    const { project, partId, posts, as } = await fixture();
    const designer = as('designer');
    const development = await designer.listItems(
      project.id,
      partId,
      posts.id,
      'development',
    );

    expect(slugs(development)).toEqual(['title-1', 'title-2', 'title-3']);
    expect(development.items[1]).toMatchObject({
      draft: {
        [titleField]: 'Title 2',
        [bodyField]: 'Sample body for item 2.',
      },
      published: null,
    });
    expect(
      await designer.listItems(project.id, partId, posts.id, 'live'),
    ).toEqual({ items: [], total: 0, referenced: {} });
  });

  it('tells when each environment was last edited, and when its items still published were last published', async () => {
    const { project, partId, posts, as } = await fixture();
    const owner = as('owner');
    const development = await owner.environmentActivity(
      project.id,
      partId,
      'development',
    );

    expect(development).toMatchObject({
      environment: 'development',
      lastPublished: null,
    });
    expect(development.lastEdited).toEqual(expect.any(Number));
    expect(await owner.environmentActivity(project.id, partId, 'live')).toEqual(
      { environment: 'live', lastEdited: null, lastPublished: null },
    );

    const editor = as('editor');
    const item = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Live post' },
    });

    expect(
      await editor.environmentActivity(project.id, partId, 'live'),
    ).toMatchObject({ lastEdited: expect.any(Number), lastPublished: null });

    await editor.publishItem(project.id, partId, posts.id, item.id, 1);

    expect(
      (await editor.environmentActivity(project.id, partId, 'live'))
        .lastPublished,
    ).toEqual(expect.any(Number));

    // Only items still published count.
    await editor.unpublishItem(project.id, partId, posts.id, item.id);

    expect(
      (await editor.environmentActivity(project.id, partId, 'live'))
        .lastPublished,
    ).toBeNull();

    for (const [role, environment] of [
      ['editor', 'development'],
      ['viewer', 'development'],
      ['viewer', 'live'],
      ['stranger', 'live'],
    ] as const) {
      await expect(
        as(role).environmentActivity(project.id, partId, environment),
      ).rejects.toMatchObject({ code: 'access_denied' });
    }
  });

  it('shows a role that sets up data the drafts of development items only', async () => {
    const { ids, workspace, project, partId, posts, as } = await fixture();
    const { id: roleId } = await createRoles(db, ids.owner).createRole(
      workspace.id,
      {
        name: 'Data',
        startsWith: 'nothing',
        rules: [{ action: 'data.edit', allows: true }],
      },
    );
    await createSharing(db, { id: ids.owner, email: 'owner' }).changeRole(
      project.id,
      ids.viewer,
      roleId,
    );
    const values = { [titleField]: 'Not published' };
    const sample = await as('viewer').createItem(
      project.id,
      partId,
      posts.id,
      'development',
      { values },
    );
    const live = await as('owner').createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values },
    );

    expect(
      await as('viewer').getItem(
        project.id,
        partId,
        posts.id,
        'development',
        sample.id,
      ),
    ).toMatchObject({ draft: values });
    await expect(
      as('viewer').getItem(project.id, partId, posts.id, 'live', live.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('keeps development data from editors, viewers and other workspaces', async () => {
    const { project, partId, posts, as } = await fixture();
    const [sample] = (
      await as('owner').listItems(project.id, partId, posts.id, 'development')
    ).items;

    for (const role of ['editor', 'viewer', 'stranger'] as const) {
      const actor = as(role);

      for (const attempt of [
        () => actor.listItems(project.id, partId, posts.id, 'development'),
        () =>
          actor.getItem(
            project.id,
            partId,
            posts.id,
            'development',
            sample!.id,
          ),
        () =>
          actor.createItem(project.id, partId, posts.id, 'development', {
            values: { [titleField]: 'Sneaked in' },
          }),
        () =>
          actor.saveItem(
            project.id,
            partId,
            posts.id,
            'development',
            sample!.id,
            1,
            { values: { [titleField]: 'Changed' } },
          ),
        () =>
          actor.deleteItem(
            project.id,
            partId,
            posts.id,
            'development',
            sample!.id,
            1,
          ),
        () => actor.addSampleItems(project.id, partId, posts.id),
        () => actor.copyLiveItems(project.id, partId, posts.id),
      ]) {
        await expect(attempt()).rejects.toMatchObject({
          code: 'access_denied',
        });
      }
    }
  });

  it('keeps the two apart, each with its own addresses', async () => {
    const { project, partId, posts, as } = await fixture();
    const designer = as('designer');
    const live = await as('editor').createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values: { [titleField]: 'Title 1' } },
    );
    const development = await designer.createItem(
      project.id,
      partId,
      posts.id,
      'development',
      { values: { [titleField]: 'Mine' } },
    );

    // The samples' address is free in live data.
    expect(live).toMatchObject({ slug: 'title-1', position: 0 });
    expect(development).toMatchObject({ slug: 'mine', position: 3 });
    await expect(
      designer.getItem(project.id, partId, posts.id, 'live', development.id),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      designer.saveItem(
        project.id,
        partId,
        posts.id,
        'development',
        live.id,
        1,
        {
          values: { [titleField]: 'Moved' },
        },
      ),
    ).rejects.toMatchObject({ code: 'access_denied' });
    expect(
      slugs(await designer.listItems(project.id, partId, posts.id, 'live')),
    ).toEqual(['title-1']);
  });

  it('publishes only live items', async () => {
    const { project, partId, posts, as } = await fixture();
    const [sample] = (
      await as('owner').listItems(project.id, partId, posts.id, 'development')
    ).items;

    await expect(
      as('owner').publishItem(project.id, partId, posts.id, sample!.id, 1),
    ).rejects.toMatchObject({ code: 'access_denied' });
  });

  it('adds more samples at free addresses, within the limit of its own data', async () => {
    const { project, partId, posts, as } = await fixture();
    const designer = as('designer');

    await designer.addSampleItems(project.id, partId, posts.id);
    expect(
      slugs(
        await designer.listItems(project.id, partId, posts.id, 'development'),
      ),
    ).toEqual([
      'title-1',
      'title-2',
      'title-3',
      'title-1-2',
      'title-2-2',
      'title-3-2',
    ]);

    // Fill development data to one under the limit.
    await binding
      .prepare(
        `INSERT INTO collection_items (id, collection_id, application_id, environment, slug, position, draft) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 993) SELECT lower(hex(randomblob(16))), ?1, ?2, 'development', 'filler-' || i, 100 + i, '{}' FROM n`,
      )
      .bind(posts.id, project.id)
      .run();
    await expect(
      designer.addSampleItems(project.id, partId, posts.id),
    ).rejects.toMatchObject({ code: 'collection_limit' });
    expect(
      await as('editor').createItem(project.id, partId, posts.id, 'live', {
        values: {},
      }),
    ).toMatchObject({ position: 0 });
  });

  it('adds a chosen number of samples only to development data and rejects invalid amounts', async () => {
    const { project, partId, posts, as } = await fixture();
    const designer = as('designer');
    await designer.addSampleItems(project.id, partId, posts.id, 7);
    expect(
      (await designer.listItems(project.id, partId, posts.id, 'development'))
        .total,
    ).toBe(10);
    expect(
      (await designer.listItems(project.id, partId, posts.id, 'live')).total,
    ).toBe(0);

    // A repeated slug must get a new address, including at the maximum size.
    // Previously even 35 samples exceeded D1's SQL parameter limit.
    await designer.addSampleItems(project.id, partId, posts.id, 35);
    await designer.addSampleItems(project.id, partId, posts.id, 100);
    const generated = await designer.listItems(
      project.id,
      partId,
      posts.id,
      'development',
      { pageSize: 100 },
    );
    expect(generated.total).toBe(145);
    expect(new Set(generated.items.map((item) => item.slug)).size).toBe(
      generated.items.length,
    );
    expect(
      (await designer.listItems(project.id, partId, posts.id, 'live')).total,
    ).toBe(0);

    for (const count of [0, 101, 1.5]) {
      await expect(
        designer.addSampleItems(project.id, partId, posts.id, count),
      ).rejects.toMatchObject({ _tag: 'InvalidInputError' });
    }
  });

  it('replaces development data with copies of live drafts that keep their IDs, leaving live data alone', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const first = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'First', [bodyField]: 'Published' },
      },
    );
    await editor.publishItem(project.id, partId, posts.id, first.id, 1);
    await editor.saveItem(project.id, partId, posts.id, 'live', first.id, 1, {
      values: { [titleField]: 'First', [bodyField]: 'Drafted' },
    });
    const second = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values: { [titleField]: 'Second' } },
    );
    await editor.deleteItem(project.id, partId, posts.id, 'live', second.id, 1);
    const third = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Third' },
      },
    );
    const designer = as('designer');
    const liveBefore = await designer.listItems(
      project.id,
      partId,
      posts.id,
      'live',
    );

    await designer.copyLiveItems(project.id, partId, posts.id);
    const development = await designer.listItems(
      project.id,
      partId,
      posts.id,
      'development',
    );

    expect(development.items).toEqual([
      expect.objectContaining({
        id: first.id,
        environment: 'development',
        slug: 'first',
        revision: 1,
        draft: { [titleField]: 'First', [bodyField]: 'Drafted' },
        published: null,
      }),
      expect.objectContaining({
        id: third.id,
        slug: 'third',
        draft: { [titleField]: 'Third' },
      }),
    ]);
    expect(
      await designer.listItems(project.id, partId, posts.id, 'live'),
    ).toEqual(liveBefore);

    // A copy and its live item share an ID but are written apart.
    await designer.saveItem(
      project.id,
      partId,
      posts.id,
      'development',
      first.id,
      1,
      { values: { [titleField]: 'Changed copy' } },
    );
    await designer.deleteItem(
      project.id,
      partId,
      posts.id,
      'development',
      third.id,
      1,
    );
    expect(
      await designer.listItems(project.id, partId, posts.id, 'live'),
    ).toEqual(liveBefore);
    await editor.saveItem(project.id, partId, posts.id, 'live', first.id, 2, {
      values: { [titleField]: 'Changed live' },
    });
    expect(
      await designer.getItem(
        project.id,
        partId,
        posts.id,
        'development',
        first.id,
      ),
    ).toMatchObject({ revision: 2, draft: { [titleField]: 'Changed copy' } });

    // Copying again replaces the copies, bringing deleted ones back with a
    // new revision so stale edits are refused.
    await designer.copyLiveItems(project.id, partId, posts.id);
    const copiedAgain = await designer.listItems(
      project.id,
      partId,
      posts.id,
      'development',
    );
    expect(copiedAgain.items).toEqual([
      expect.objectContaining({
        id: first.id,
        revision: 3,
        draft: { [titleField]: 'Changed live' },
      }),
      expect.objectContaining({ id: third.id, revision: 2 }),
    ]);
    expect(copiedAgain.total).toBe(2);
    expect(
      (
        await db
          .select({ operation: auditEvents.operation })
          .from(auditEvents)
          .where(
            and(
              eq(auditEvents.applicationId, project.id),
              eq(auditEvents.operation, 'items.copied'),
            ),
          )
      ).length,
    ).toBe(2);
  });
});

describe('changing fields', () => {
  const asNumber = postFields.map((field) =>
    field.id === bodyField ? { ...field, type: 'number' } : field,
  );

  it('converts more values than one statement takes, in several', async () => {
    const { project, posts, partId, as } = await fixture();
    // About 600,000 characters of addresses, past one parameter's share.
    const items = Array.from({ length: 300 }, (_, index) => ({
      id: crypto.randomUUID(),
      collectionId: posts.id,
      applicationId: project.id,
      environment: 'live' as const,
      slug: `item-${index}`,
      position: index,
      draft: JSON.stringify({
        [linkField]: {
          type: 'openUrl',
          url: `https://example.com/${index}/${'a'.repeat(1900)}`,
        },
      }),
    }));

    for (let start = 0; start < items.length; start += 10) {
      await db.insert(collectionItems).values(items.slice(start, start + 10));
    }

    await as('designer').saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: postFields.map((field) =>
        field.id === linkField ? { ...field, type: 'long-text' } : field,
      ),
    });

    for (const item of [items[0]!, items[299]!]) {
      expect(await storedDraft(item.id)).toEqual({
        [linkField]: `https://example.com/${item.position}/${'a'.repeat(1900)}`,
      });
    }
  });

  it('previews and converts values when a field changes type, in both environments', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const designer = as('designer');
    const twelve = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Twelve', [bodyField]: ' 12 ' },
      },
    );
    await editor.publishItem(project.id, partId, posts.id, twelve.id, 1);
    const words = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      {
        values: { [titleField]: 'Words', [bodyField]: 'about 5' },
      },
    );
    const sample = await designer.createItem(
      project.id,
      partId,
      posts.id,
      'development',
      { values: { [titleField]: 'Sample', [bodyField]: '3' } },
    );

    // Only live items count, once each.
    expect(
      await designer.previewFields(project.id, partId, posts.id, {
        fields: asNumber,
      }),
    ).toEqual({
      changes: [
        {
          fieldId: bodyField,
          name: 'Body',
          values: 2,
          lost: 1,
          examples: ['about 5'],
        },
      ],
      required: [],
    });
    await expect(
      editor.previewFields(project.id, partId, posts.id, { fields: asNumber }),
    ).rejects.toMatchObject({ code: 'access_denied' });

    await designer.saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: asNumber,
    });
    expect(
      await editor.getItem(project.id, partId, posts.id, 'live', twelve.id),
    ).toMatchObject({
      revision: 1,
      publishedRevision: 1,
      draft: { [bodyField]: 12 },
      published: { [bodyField]: 12 },
    });
    expect(await storedDraft(words.id)).toEqual({ [titleField]: 'Words' });
    expect(await storedDraft(sample.id)).toMatchObject({ [bodyField]: 3 });
  });

  it('converts the kept values of a field restored with another type', async () => {
    const { project, partId, posts, as } = await fixture();
    const designer = as('designer');
    const item = await as('editor').createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values: { [titleField]: 'Kept', [bodyField]: '40' } },
    );
    await designer.saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: [postFields[0]],
    });
    await designer.saveCollection(project.id, partId, posts.id, 2, {
      name: 'Posts',
      fields: [postFields[0], { ...postFields[1]!, type: 'number' }],
    });

    expect(await storedDraft(item.id)).toEqual({
      [titleField]: 'Kept',
      [bodyField]: 40,
    });
  });

  it('counts the live items a newly required field leaves empty', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Filled', [bodyField]: 'Body' },
    });
    await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Empty' },
    });
    const preview = await as('designer').previewFields(
      project.id,
      partId,
      posts.id,
      {
        fields: postFields.map((field) =>
          field.id === bodyField ? { ...field, required: true } : field,
        ),
      },
    );

    // The development samples are not counted.
    expect(preview).toEqual({
      changes: [],
      required: [{ fieldId: bodyField, name: 'Body', missing: 1 }],
    });
  });

  it('erases a removed field from every item, deleted ones too', async () => {
    const { project, partId, posts, as } = await fixture();
    const editor = as('editor');
    const designer = as('designer');
    const kept = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Kept', [bodyField]: 'Secret' },
    });
    await editor.publishItem(project.id, partId, posts.id, kept.id, 1);
    const deleted = await editor.createItem(
      project.id,
      partId,
      posts.id,
      'live',
      { values: { [titleField]: 'Gone', [bodyField]: 'Secret too' } },
    );
    await editor.deleteItem(
      project.id,
      partId,
      posts.id,
      'live',
      deleted.id,
      1,
    );

    // Only a removed field is erased.
    await expect(
      designer.eraseField(project.id, partId, posts.id, bodyField, 1),
    ).rejects.toMatchObject({ code: 'collection_conflict' });
    await designer.saveCollection(project.id, partId, posts.id, 1, {
      name: 'Posts',
      fields: postFields.filter((field) => field.id !== bodyField),
    });
    await expect(
      editor.eraseField(project.id, partId, posts.id, bodyField, 2),
    ).rejects.toMatchObject({ code: 'access_denied' });
    await expect(
      designer.eraseField(project.id, partId, posts.id, bodyField, 1),
    ).rejects.toMatchObject({ code: 'collection_conflict' });

    const erased = await designer.eraseField(
      project.id,
      partId,
      posts.id,
      bodyField,
      2,
    );

    expect(erased).toMatchObject({ revision: 3 });
    expect(
      erased.retiredFields.find((entry) => entry.field.id === bodyField)
        ?.erasedAt,
    ).toEqual(expect.any(Number));

    for (const id of [kept.id, deleted.id]) {
      const [row] = await db
        .select({
          draft: collectionItems.draft,
          published: collectionItems.published,
        })
        .from(collectionItems)
        .where(eq(collectionItems.id, id));

      expect(row!.draft).not.toContain('Secret');
      expect(row!.published ?? '').not.toContain('Secret');
    }

    expect(
      await db
        .select({ operation: auditEvents.operation })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.applicationId, project.id),
            eq(auditEvents.operation, 'collection.field_erased'),
          ),
        ),
    ).toHaveLength(1);
  });
});

describe('reference fields', () => {
  const authorField = crypto.randomUUID();

  /** A Posts collection with a Writer field pointing at a People one. */
  async function referencing() {
    const base = await fixture();
    const { project, partId, as } = base;
    const people = await as('owner').createCollection(project.id, partId, {
      name: 'People',
      fields: oneField,
    });
    const writer = {
      id: authorField,
      name: 'Writer',
      type: 'reference',
      collectionId: people.id,
    };
    const posts = await as('owner').saveCollection(
      project.id,
      partId,
      base.posts.id,
      1,
      { name: 'Posts', fields: [...postFields, writer] },
    );

    return { ...base, people, posts, writer };
  }

  it('points only at items of its collection, in the same data', async () => {
    const { project, partId, posts, people, as } = await referencing();
    const editor = as('editor');
    const designer = as('designer');
    const ada = await editor.createItem(project.id, partId, people.id, 'live', {
      values: { [titleField]: 'Ada' },
    });
    const post = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Hello', [authorField]: ada.id },
    });
    const sample = (
      await designer.listItems(project.id, partId, people.id, 'development')
    ).items[0]!;
    const other = await referencing();
    const stranger = await other
      .as('editor')
      .createItem(other.project.id, other.partId, other.people.id, 'live', {
        values: { [titleField]: 'Elsewhere' },
      });

    expect(
      (await editor.listItems(project.id, partId, posts.id, 'live')).referenced,
    ).toEqual({ [ada.id]: 'Ada' });

    // Development items, items of another collection and items of another
    // project are not there to point at.
    for (const target of [sample.id, post.id, stranger.id]) {
      await expect(
        editor.createItem(project.id, partId, posts.id, 'live', {
          values: { [titleField]: 'Wrong', [authorField]: target },
        }),
      ).rejects.toMatchObject({ code: 'item_reference_missing' });
    }

    await expect(
      designer.createItem(project.id, partId, posts.id, 'development', {
        values: { [titleField]: 'Draft', [authorField]: ada.id },
      }),
    ).rejects.toMatchObject({ code: 'item_reference_missing' });

    // A development copy keeps its live item's ID, so the reference holds.
    await designer.copyLiveItems(project.id, partId, people.id);
    await designer.copyLiveItems(project.id, partId, posts.id);
    expect(
      await designer.listItems(project.id, partId, posts.id, 'development'),
    ).toMatchObject({
      items: [{ id: post.id, draft: { [authorField]: ada.id } }],
      referenced: { [ada.id]: 'Ada' },
    });

    // Deleting an item leaves references to it pointing at nothing.
    await editor.deleteItem(project.id, partId, people.id, 'live', ada.id, 1);
    expect(
      (await editor.listItems(project.id, partId, posts.id, 'live')).referenced,
    ).toEqual({});
    await expect(
      editor.saveItem(project.id, partId, posts.id, 'live', post.id, 1, {
        values: { [titleField]: 'Hello again', [authorField]: ada.id },
      }),
    ).rejects.toMatchObject({ code: 'item_reference_missing' });
  });

  it('shows viewers the titles of published items only', async () => {
    const { project, partId, posts, people, as } = await referencing();
    const editor = as('editor');
    const ada = await editor.createItem(project.id, partId, people.id, 'live', {
      values: { [titleField]: 'Ada' },
    });
    const post = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Hello', [authorField]: ada.id },
    });
    await editor.publishItem(project.id, partId, posts.id, post.id, 1);

    expect(
      (await as('viewer').listItems(project.id, partId, posts.id, 'live'))
        .referenced,
    ).toEqual({});

    await editor.publishItem(project.id, partId, people.id, ada.id, 1);
    expect(
      (await as('viewer').listItems(project.id, partId, posts.id, 'live'))
        .referenced,
    ).toEqual({ [ada.id]: 'Ada' });

    // An item with no title reads as its address.
    const untitled = await editor.createItem(
      project.id,
      partId,
      people.id,
      'live',
      { values: {}, slug: 'someone' },
    );
    await editor.saveItem(project.id, partId, posts.id, 'live', post.id, 1, {
      values: { [titleField]: 'Hello', [authorField]: untitled.id },
    });
    expect(
      (await editor.listItems(project.id, partId, posts.id, 'live')).referenced,
    ).toEqual({ [untitled.id]: 'someone', [ada.id]: 'Ada' });
  });

  it('points only at collections of the project, which cannot be deleted while it does', async () => {
    const { project, partId, posts, people, writer, as } = await referencing();
    const owner = as('owner');
    const other = await referencing();

    for (const collectionId of [crypto.randomUUID(), other.people.id]) {
      await expect(
        owner.createCollection(project.id, partId, {
          name: 'Elsewhere',
          fields: [...oneField, { ...writer, collectionId }],
        }),
      ).rejects.toMatchObject({ code: 'field_collection_missing' });
      await expect(
        owner.saveCollection(project.id, partId, posts.id, 2, {
          name: 'Posts',
          fields: [...postFields, { ...writer, collectionId }],
        }),
      ).rejects.toMatchObject({ code: 'field_collection_missing' });
    }

    await expect(
      owner.deleteCollection(project.id, partId, people.id, 1),
    ).rejects.toMatchObject({
      code: 'collection_in_use',
      details: { collections: ['Posts'] },
    });

    // A collection can point at itself, and still be deleted.
    const pages = await owner.createCollection(project.id, partId, {
      name: 'Pages',
      fields: [...oneField, { ...writer, name: 'Parent' }],
    });
    const selfReferencing = await owner.saveCollection(
      project.id,
      partId,
      pages.id,
      1,
      {
        name: 'Pages',
        fields: [
          ...oneField,
          { ...writer, name: 'Parent', collectionId: pages.id },
        ],
      },
    );
    await owner.deleteCollection(
      project.id,
      partId,
      pages.id,
      selfReferencing.revision,
    );

    // Once no field points at it, it can go.
    await owner.saveCollection(project.id, partId, posts.id, 2, {
      name: 'Posts',
      fields: postFields,
    });
    await owner.deleteCollection(project.id, partId, people.id, 1);
  });

  it('empties references when a field points at another collection', async () => {
    const { project, partId, posts, people, writer, as } = await referencing();
    const editor = as('editor');
    const ada = await editor.createItem(project.id, partId, people.id, 'live', {
      values: { [titleField]: 'Ada' },
    });
    const post = await editor.createItem(project.id, partId, posts.id, 'live', {
      values: { [titleField]: 'Hello', [authorField]: ada.id },
    });
    const fields = [...postFields, { ...writer, collectionId: posts.id }];

    expect(
      await as('designer').previewFields(project.id, partId, posts.id, {
        fields,
      }),
    ).toMatchObject({
      changes: [{ fieldId: authorField, values: 1, lost: 1 }],
    });
    await as('designer').saveCollection(project.id, partId, posts.id, 2, {
      name: 'Posts',
      fields,
    });
    expect(await storedDraft(post.id)).toEqual({ [titleField]: 'Hello' });
  });
});
