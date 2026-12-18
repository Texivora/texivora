import { readdir, readFile } from 'node:fs/promises';
import { createDatabase } from '@texivora/database';
import {
  providerBudgets,
  providerReservations,
} from '@texivora/database/schema';
import { eq } from 'drizzle-orm';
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
  blockSampleRequests,
  reserveSampleRequest,
  sampleProviderBudget,
  sampleRequestWait,
} from '../src/services/provider-budget';
import { SampleRateLimit } from '../src/services/sample-rate-limit';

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
beforeEach(async () => {
  await db.delete(providerReservations);
  await db.delete(providerBudgets);
});
const start = Date.UTC(2026, 11, 18, 12);

function metadata(remaining: number) {
  return Response.json({
    data: {
      free_model_daily_requests: { remaining },
      label: 'must never be persisted',
    },
  });
}

async function seed(now: number, remaining = 1000) {
  await db.insert(providerBudgets).values({
    id: sampleProviderBudget,
    remaining,
    day: Math.floor(now / 86400000) * 86400000,
    observedAt: now,
    checkedAt: now,
  });
}

describe('shared OpenRouter admission', () => {
  it('uses real metadata fields and fails closed when discovery is unavailable', async () => {
    const fetchQuota = vi.fn<typeof fetch>().mockResolvedValue(metadata(2));
    await reserveSampleRequest(db, 'private-key', () => start, fetchQuota);
    await reserveSampleRequest(db, 'private-key', () => start, fetchQuota);
    await expect(
      reserveSampleRequest(db, 'private-key', () => start, fetchQuota),
    ).rejects.toMatchObject({ retryAfterMs: 43200000 });
    expect(fetchQuota).toHaveBeenCalledTimes(1);
    expect(
      JSON.stringify(await db.select().from(providerBudgets)),
    ).not.toContain('private-key');
    await db.delete(providerReservations);
    await db.delete(providerBudgets);
    fetchQuota.mockResolvedValue(
      Response.json({ error: 'private provider text' }, { status: 503 }),
    );
    await expect(
      reserveSampleRequest(db, 'private-key', () => start, fetchQuota),
    ).rejects.toBeInstanceOf(SampleRateLimit);
    expect(await db.select().from(providerReservations)).toHaveLength(0);
  });
  it('leases quota discovery so simultaneous jobs do not each query the key endpoint', async () => {
    const fetchQuota = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => metadata(1000));
    await Promise.allSettled(
      Array.from({ length: 30 }, () =>
        reserveSampleRequest(db, 'key', () => start, fetchQuota),
      ),
    );
    expect(fetchQuota).toHaveBeenCalledTimes(1);
    await Promise.allSettled(
      Array.from({ length: 30 }, () =>
        reserveSampleRequest(db, 'key', () => start + 1000, fetchQuota),
      ),
    );
    expect(fetchQuota).toHaveBeenCalledTimes(1);
    expect(await db.select().from(providerReservations)).toHaveLength(20);
    expect(await sampleRequestWait(db, start)).toBe(start + 60001);
  });

  it('honors quota discovery throttling without admitting inference requests', async () => {
    const fetchQuota = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('private quota error', {
        status: 429,
        headers: { 'Retry-After': '120' },
      }),
    );
    await expect(
      reserveSampleRequest(db, 'key', () => start, fetchQuota),
    ).rejects.toMatchObject({ retryAfterMs: 120000 });
    await expect(
      reserveSampleRequest(db, 'other job', () => start + 1000, fetchQuota),
    ).rejects.toMatchObject({ retryAfterMs: 119000 });
    expect(fetchQuota).toHaveBeenCalledTimes(1);
    expect(await db.select().from(providerReservations)).toHaveLength(0);
  });

  it('atomically shares 20 rolling-minute requests across simultaneous jobs', async () => {
    await seed(start);
    const results = await Promise.allSettled(
      Array.from({ length: 50 }, () =>
        reserveSampleRequest(db, 'key', () => start),
      ),
    );
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(20);
    expect(await db.select().from(providerReservations)).toHaveLength(20);
    expect(await sampleRequestWait(db, start)).toBe(start + 60001);
    // Restarting a caller does not create a fresh budget.
    await expect(
      reserveSampleRequest(db, 'key', () => start + 59000),
    ).rejects.toMatchObject({ retryAfterMs: 1001 });
    const fetchQuota = vi.fn<typeof fetch>().mockResolvedValue(metadata(980));
    await reserveSampleRequest(db, 'key', () => start + 60001, fetchQuota);
    expect(await db.select().from(providerReservations)).toHaveLength(21);
  });
  it('respects a smaller daily quota across callers and refreshes at UTC rollover', async () => {
    await seed(start, 3);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        reserveSampleRequest(db, 'key', () => start),
      ),
    );
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(3);
    const tomorrow = Date.UTC(2026, 11, 19);
    expect(await sampleRequestWait(db, start)).toBe(tomorrow);
    const fetchQuota = vi.fn<typeof fetch>().mockResolvedValue(metadata(50));
    await reserveSampleRequest(db, 'key', () => tomorrow, fetchQuota);
    expect(fetchQuota).toHaveBeenCalledTimes(1);
  });
  it('shares provider throttles, preserves reset times and never refunds failed calls', async () => {
    await seed(start);
    await reserveSampleRequest(db, 'key', () => start);
    await blockSampleRequests(db, new SampleRateLimit(120000, 5), start);
    await expect(
      reserveSampleRequest(db, 'another-job', () => start + 1000),
    ).rejects.toMatchObject({ retryAfterMs: 119000 });
    const [budget] = await db
      .select()
      .from(providerBudgets)
      .where(eq(providerBudgets.id, sampleProviderBudget));
    expect(budget!.rpm).toBe(5);
    expect(await db.select().from(providerReservations)).toHaveLength(1);
  });
  it('does not restore daily capacity when refreshed metadata omits in-flight usage', async () => {
    await seed(start, 3);
    await reserveSampleRequest(db, 'key', () => start);
    await reserveSampleRequest(db, 'key', () => start);
    const fetchQuota = vi.fn<typeof fetch>().mockResolvedValue(metadata(3));
    await reserveSampleRequest(db, 'key', () => start + 60001, fetchQuota);
    await expect(
      reserveSampleRequest(db, 'key', () => start + 60002, fetchQuota),
    ).rejects.toBeInstanceOf(SampleRateLimit);
    expect(await db.select().from(providerReservations)).toHaveLength(3);
  });
});
