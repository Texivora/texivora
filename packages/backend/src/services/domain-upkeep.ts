import { retiredHostnames, siteDomains } from '@texivora/database/schema';
import { and, asc, eq, lte, ne } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Database } from './database';
import { readDomainProof } from './domain-proof';
import { Execution } from './execution';
import { Hostnames } from './hostnames';

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
/** How many of each kind one run takes. The next run is a minute later. */
const perRun = 10;
/** How long a run has something to itself, and when a failed one is retried. */
const lease = 5 * minute;
/** How long a site keeps its domain without its code in DNS. */
const grace = 3 * day;
/** How long someone is likely to wait for a domain they just proved. */
const settingUp = 10 * minute;

type Claim = typeof siteDomains.$inferSelect;
type HostnameState = 'active' | 'pending' | 'gone';

/** What a proven domain is after a look at its DNS and at Cloudflare. */
function nextStatus(
  claim: Claim,
  state: HostnameState,
  missingSince: Date | null,
) {
  if (state === 'gone') {
    return 'connecting' as const;
  }

  // Going live takes the code too. Staying live has a grace period.
  if (claim.status === 'connecting' && (state !== 'active' || missingSince)) {
    return 'connecting' as const;
  }

  return missingSince ? ('failing' as const) : ('live' as const);
}

function sinceProven(claim: Claim, now: number) {
  return now - (claim.provenAt?.getTime() ?? 0);
}

/** How long until a domain is looked at again. */
function nextCheck(
  claim: Claim,
  status: ReturnType<typeof nextStatus>,
  certain: boolean,
  now: number,
) {
  if (status === 'live') {
    return certain ? day : hour;
  }

  if (status === 'failing') {
    return hour;
  }

  const waited = sinceProven(claim, now);

  if (waited < settingUp) {
    // Due by the next run.
    return minute / 2;
  }

  return waited < day ? 10 * minute : 6 * hour;
}

const makeDomainUpkeep = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { client } = yield* Hostnames;
  const { db } = database;

  /** Has a domain removed from Cloudflare before anyone connects it again. */
  function retire(domain: string) {
    return database.query(() =>
      db.insert(retiredHostnames).values({ domain }).onConflictDoNothing(),
    );
  }

  /** Changes a claim, unless it was let go or changed hands meanwhile. */
  const change = Effect.fnUntraced(function* (
    claim: Claim,
    values: Partial<typeof siteDomains.$inferInsert>,
  ) {
    const changed = yield* database.query(() =>
      db
        .update(siteDomains)
        .set(values)
        .where(
          and(
            eq(siteDomains.id, claim.id),
            eq(siteDomains.status, claim.status),
          ),
        )
        .returning({ id: siteDomains.id }),
    );

    return changed.length > 0;
  });

  const tend = Effect.fnUntraced(function* (
    cloudflare: NonNullable<typeof client>,
    claim: Claim,
  ) {
    const now = Date.now();
    const proof = yield* readDomainProof(claim.domain, claim.code);
    const missingSince = {
      found: null,
      missing: claim.missingSince ?? new Date(now),
      unknown: claim.missingSince,
    }[proof];

    if (
      proof === 'missing' &&
      missingSince &&
      now - missingSince.getTime() > grace
    ) {
      yield* change(claim, { status: 'unproven', checkedAt: new Date(now) });

      return;
    }

    let { hostnameId } = claim;
    let state: HostnameState = 'pending';

    if (hostnameId) {
      const hostname = yield* cloudflare.read(hostnameId);
      hostnameId = hostname?.id ?? null;
      state = hostname?.state ?? 'gone';

      // Cloudflare tries less and less often, so it is asked again. Not at
      // first, as asking starts its checks over.
      if (
        hostname?.stalled &&
        claim.status === 'connecting' &&
        sinceProven(claim, now) >= settingUp
      ) {
        yield* cloudflare.refresh(hostname.id);
      }
    } else if (proof === 'found') {
      const [retired] = yield* database.query(() =>
        db
          .select()
          .from(retiredHostnames)
          .where(eq(retiredHostnames.domain, claim.domain)),
      );

      // The previous owner's goes first.
      if (!retired) {
        const created = yield* cloudflare.create(claim.domain);

        if (created === 'exists') {
          // Left behind by a run that stopped, or by a claim since let go.
          yield* retire(claim.domain);
        } else {
          hostnameId = created.id;
          state = created.state;
        }
      }
    }

    const status = nextStatus(claim, state, missingSince);
    const kept = yield* change(claim, {
      status,
      hostnameId,
      missingSince,
      checkedAt: new Date(now),
      nextCheckAt: new Date(
        now + nextCheck(claim, status, proof !== 'unknown', now),
      ),
    });

    if (!kept && hostnameId) {
      yield* retire(claim.domain);
    }
  });

  /** One that goes wrong is tried again later, and stops no other. */
  function onItsOwn<A, E, R>(work: Effect.Effect<A, E, R>) {
    return work.pipe(
      Effect.catch(() =>
        Effect.sync(() =>
          execution.logger.diagnostic('site_domain.check_failed'),
        ),
      ),
    );
  }

  /**
   * Removes the domains sites let go of from Cloudflare, connects the ones
   * that were proven, and checks that the rest still are.
   */
  const tendDomains = Effect.fnUntraced(function* () {
    if (!client) {
      return;
    }

    const now = new Date();
    const until = new Date(now.getTime() + lease);
    const retired = yield* database.query(() =>
      db
        .select()
        .from(retiredHostnames)
        .where(lte(retiredHostnames.dueAt, now))
        .orderBy(asc(retiredHostnames.dueAt))
        .limit(perRun),
    );

    yield* Effect.forEach(
      retired,
      ({ domain }) =>
        onItsOwn(
          Effect.gen(function* () {
            // Only one run takes it: a later one could remove a new owner's.
            const [taken] = yield* database.query(() =>
              db
                .update(retiredHostnames)
                .set({ dueAt: until })
                .where(
                  and(
                    eq(retiredHostnames.domain, domain),
                    lte(retiredHostnames.dueAt, now),
                  ),
                )
                .returning(),
            );

            if (taken) {
              yield* client.remove(domain);
              yield* database.query(() =>
                db
                  .delete(retiredHostnames)
                  .where(eq(retiredHostnames.domain, domain)),
              );
            }
          }),
        ),
      { concurrency: 4, discard: true },
    );

    const due = and(
      ne(siteDomains.status, 'unproven'),
      lte(siteDomains.nextCheckAt, now),
    );
    const waiting = yield* database.query(() =>
      db
        .select({ id: siteDomains.id })
        .from(siteDomains)
        .where(due)
        .orderBy(asc(siteDomains.nextCheckAt))
        .limit(perRun),
    );

    yield* Effect.forEach(
      waiting,
      ({ id }) =>
        onItsOwn(
          Effect.gen(function* () {
            const [claim] = yield* database.query(() =>
              db
                .update(siteDomains)
                .set({ nextCheckAt: until })
                .where(and(eq(siteDomains.id, id), due))
                .returning(),
            );

            if (claim) {
              yield* tend(client, claim);
            }
          }),
        ),
      { concurrency: 4, discard: true },
    );
  });

  return { tendDomains };
});

/** Keeps proven domains connected, without anyone asking for it. */
export class DomainUpkeep extends Context.Service<DomainUpkeep>()(
  '@texivora/backend/DomainUpkeep',
  { make: makeDomainUpkeep },
) {
  static layer = Layer.effect(DomainUpkeep, DomainUpkeep.make);
}
