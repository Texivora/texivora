import type { Database } from '@texivora/database';
import {
  backgroundJobs,
  providerBudgets,
  providerReservations,
} from '@texivora/database/schema';
import { eq, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { SampleJobControl } from './job-control';
import { SampleRateLimit, sampleRateLimit } from './sample-rate-limit';

// One platform OpenRouter account serves all sample jobs and free fallbacks.
export const sampleProviderBudget = 'openrouter:free';
// OpenRouter's published :free policy; /key does not expose the RPM value.
const freeRequestsPerMinute = 20;
const dayMs = 86400000;
const quota = z.object({
  data: z.object({
    free_model_daily_requests: z.object({
      remaining: z
        .number()
        .int()
        .transform((value) => Math.max(0, value)),
    }),
  }),
});

export async function reserveSampleRequest(
  db: Database,
  apiKey: string,
  clock = () => Date.now(),
  request = fetch,
  jobId?: string,
): Promise<void> {
  const now = clock();
  const day = Math.floor(now / dayMs) * dayMs;
  await db
    .insert(providerBudgets)
    .values({ id: sampleProviderBudget, rpm: freeRequestsPerMinute })
    .onConflictDoNothing();
  const [budget] = await db
    .select()
    .from(providerBudgets)
    .where(eq(providerBudgets.id, sampleProviderBudget));

  if (budget!.blockedUntil > now) {
    throw new SampleRateLimit(budget!.blockedUntil - now);
  }

  if (budget!.day !== day || budget!.checkedAt <= now - 60000) {
    // The lease's exact timestamp is a compare-and-swap token for publishing metadata.
    const lease = now + 15000;
    const claimed = await db
      .update(providerBudgets)
      .set({ refreshLease: lease })
      .where(
        sql`${providerBudgets.id} = ${sampleProviderBudget} AND ${providerBudgets.refreshLease} <= ${now} AND ${providerBudgets.blockedUntil} <= ${now} AND (${providerBudgets.day} <> ${day} OR ${providerBudgets.checkedAt} <= ${now - 60000})`,
      )
      .returning();

    if (!claimed.length) {
      throw new SampleRateLimit(1000);
    }

    try {
      const response = await request('https://openrouter.ai/api/v1/key', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        await response.body?.cancel();
        throw response.status === 429
          ? sampleRateLimit(response.headers, clock())
          : new Error('Provider quota unavailable.');
      }

      const remaining = quota.parse(await response.json()).data
        .free_model_daily_requests.remaining;
      await db
        .update(providerBudgets)
        .set({
          remaining: sql`CASE WHEN ${providerBudgets.day} = ${day} THEN min(${remaining}, max(0, ${providerBudgets.remaining} - (SELECT count(*) FROM provider_reservations r WHERE r.budget_id = ${sampleProviderBudget} AND r.created_at >= ${providerBudgets.observedAt} AND r.created_at < ${now}))) ELSE ${remaining} END`,
          observedAt: now,
          checkedAt: now,
          day,
          refreshLease: 0,
        })
        .where(
          sql`${providerBudgets.id} = ${sampleProviderBudget} AND ${providerBudgets.refreshLease} = ${lease}`,
        );
    } catch (error) {
      const pause =
        error instanceof SampleRateLimit ? error.retryAfterMs : 60000;
      // Never grant unlimited capacity or retain a provider payload on discovery failure.
      await db
        .update(providerBudgets)
        .set({
          refreshLease: 0,
          blockedUntil: sql`max(${providerBudgets.blockedUntil}, ${clock() + pause})`,
        })
        .where(
          sql`${providerBudgets.id} = ${sampleProviderBudget} AND ${providerBudgets.refreshLease} = ${lease}`,
        );
      throw new SampleRateLimit(pause);
    }

    await db
      .delete(providerReservations)
      .where(lt(providerReservations.createdAt, Math.min(day, now - 60000)));

    return reserveSampleRequest(db, apiKey, clock, request, jobId);
  }

  const id = crypto.randomUUID();
  const reserved = await db
    .insert(providerReservations)
    .select(
      sql`SELECT ${id}, ${sampleProviderBudget}, ${now} FROM provider_budgets b WHERE b.id = ${sampleProviderBudget} AND b.day = ${day} AND b.checked_at > ${now - 60000} AND b.blocked_until <= ${now} AND ${jobId ? sql`EXISTS (SELECT 1 FROM background_jobs j WHERE j.id = ${jobId} AND j.command = 'active')` : sql`1`} AND (SELECT count(*) FROM provider_reservations r WHERE r.budget_id = b.id AND r.created_at >= ${now - 60000}) < b.rpm AND (SELECT count(*) FROM provider_reservations r WHERE r.budget_id = b.id AND r.created_at >= b.observed_at) < b.remaining`,
    )
    .returning();

  if (!reserved.length) {
    if (jobId) {
      const [job] = await db
        .select({ command: backgroundJobs.command })
        .from(backgroundJobs)
        .where(eq(backgroundJobs.id, jobId));

      if (job && job.command !== 'active') {
        throw new SampleJobControl(job.command);
      }
    }

    const [usage] = await db
      .select({
        recent: sql<number>`count(CASE WHEN created_at >= ${now - 60000} THEN 1 END)`,
        sinceObservation: sql<number>`count(CASE WHEN created_at >= ${budget!.observedAt} THEN 1 END)`,
        first: sql<
          number | null
        >`min(CASE WHEN created_at >= ${now - 60000} THEN created_at END)`,
      })
      .from(providerReservations)
      .where(eq(providerReservations.budgetId, sampleProviderBudget));
    const retryAt =
      usage!.sinceObservation >= budget!.remaining
        ? day + dayMs
        : Math.max(budget!.blockedUntil, (usage!.first ?? now) + 60001);
    throw new SampleRateLimit(Math.max(1000, retryAt - now));
  }

  // Reservations include failed calls and remain durable across Worker restarts.
}

export async function blockSampleRequests(
  db: Database,
  limit: SampleRateLimit,
  now = Date.now(),
) {
  await db
    .update(providerBudgets)
    .set({
      blockedUntil: sql`max(${providerBudgets.blockedUntil}, ${now + limit.retryAfterMs})`,
      ...(limit.requestsPerMinute === undefined
        ? {}
        : {
            rpm: sql`min(${providerBudgets.rpm}, ${limit.requestsPerMinute})`,
          }),
    })
    .where(eq(providerBudgets.id, sampleProviderBudget));
}

export async function sampleRequestWait(db: Database, now = Date.now()) {
  const [budget] = await db
    .select()
    .from(providerBudgets)
    .where(eq(providerBudgets.id, sampleProviderBudget));

  if (!budget) {
    return null;
  }

  const [usage] = await db
    .select({
      recent: sql<number>`count(CASE WHEN created_at >= ${now - 60000} THEN 1 END)`,
      daily: sql<number>`count(CASE WHEN created_at >= ${budget.observedAt} THEN 1 END)`,
      first: sql<
        number | null
      >`min(CASE WHEN created_at >= ${now - 60000} THEN created_at END)`,
    })
    .from(providerReservations)
    .where(eq(providerReservations.budgetId, sampleProviderBudget));
  const day = Math.floor(now / dayMs) * dayMs;
  const dailyReset =
    budget.day === day && usage!.daily >= budget.remaining ? day + dayMs : 0;
  const minuteReset =
    usage!.recent >= budget.rpm ? (usage!.first ?? now) + 60001 : 0;
  const reset = Math.max(budget.blockedUntil, dailyReset, minuteReset);

  return reset > now ? reset : null;
}
