import { retiredHostnames, siteDomains } from '@texivora/database/schema';
import { and, asc, eq, isNull, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import type { SQLiteUpdateSetSource } from 'drizzle-orm/sqlite-core';
import { Context, Effect, Layer } from 'effect';
import { Database } from './database';
import {
  type Claim,
  claimIsOpen,
  makeProveClaim,
  statusEvent,
} from './domain-claims';
import { readDomainProof } from './domain-proof';
import { Execution } from './execution';
import { Hostnames } from './hostnames';

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
/** How many of each kind one run takes. The next run is a minute later. */
const perRun = 10;
/** Looking for a record takes DNS only, so a run manages more of those. */
const lookingPerRun = 30;
/** How long a run has something to itself, and when a failed one is retried. */
const lease = 5 * minute;
/** How long a site keeps its domain without its code in DNS. */
export const grace = 3 * day;
/** How long someone is likely to wait for a domain they just proved. */
const settingUp = 10 * minute;

type Changes = SQLiteUpdateSetSource<typeof siteDomains>;
type HostnameState = 'active' | 'pending' | 'gone';

/** What a proven domain is after a look at its DNS and at Cloudflare. */
function nextStatus(
  claim: Claim,
  state: HostnameState,
  proven: boolean,
  missingSince: Date | null,
) {
  if (state === 'gone') {
    return 'connecting' as const;
  }

  // Going live takes seeing the code now. Staying live has a grace period.
  if (claim.status === 'connecting' && (state !== 'active' || !proven)) {
    return 'connecting' as const;
  }

  return missingSince ? ('failing' as const) : ('live' as const);
}

/** Why a domain's status changed, for its project's history. */
function changeReason(from: Claim['status'], to: Claim['status']) {
  switch (to) {
    case 'live':
      return from === 'failing' ? 'code_restored' : 'connected';
    case 'failing':
      return 'code_missing';
    case 'connecting':
      return 'not_pointing_here';
    case 'unproven':
      return 'code_missing_too_long';
  }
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
  const { client, target } = yield* Hostnames;
  const proveClaim = yield* makeProveClaim;
  const { db } = database;

  /** Has a domain removed from Cloudflare before anyone connects it again. */
  function retire(domain: string) {
    return database.query(() =>
      db.insert(retiredHostnames).values({ domain }).onConflictDoNothing(),
    );
  }

  /**
   * Changes a claim, unless it was let go or changed hands meanwhile. A new
   * status is recorded in the same write.
   */
  const change = Effect.fnUntraced(function* (
    claim: Claim,
    status: Claim['status'],
    values: Omit<Changes, 'status'>,
  ) {
    const unchanged = and(
      eq(siteDomains.id, claim.id),
      eq(siteDomains.status, claim.status),
    );
    const update = db
      .update(siteDomains)
      .set({ ...values, status })
      .where(unchanged)
      .returning({ id: siteDomains.id });

    if (status === claim.status) {
      return (yield* database.query(() => update)).length > 0;
    }

    const [, changed] = yield* database.query(() =>
      db.batch([
        statusEvent(
          db,
          execution.id,
          unchanged,
          status,
          changeReason(claim.status, status),
        ),
        update,
      ]),
    );

    return changed.length > 0;
  });

  const tend = Effect.fnUntraced(function* (
    cloudflare: NonNullable<typeof client>,
    claim: Claim,
  ) {
    const now = Date.now();
    const proof = yield* readDomainProof(claim.domain, claim.code, target);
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
      yield* change(claim, 'unproven', { checkedAt: new Date(now) });

      return;
    }

    // Kept even if Cloudflare can't be reached, or a code that came back would
    // not start the grace period over.
    if (missingSince?.getTime() !== claim.missingSince?.getTime()) {
      yield* change(claim, claim.status, { missingSince });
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
        yield* cloudflare.refresh(hostname);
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

    const status = nextStatus(claim, state, proof === 'found', missingSince);
    const next = now + nextCheck(claim, status, proof !== 'unknown', now);
    const kept = yield* change(claim, status, {
      hostnameId,
      missingSince,
      checkedAt: new Date(now),
      busyUntil: null,
      // Someone may have asked for another look since this one started.
      nextCheckAt: sql`CASE WHEN ${siteDomains.nextCheckAt} IS ${claim.nextCheckAt?.getTime() ?? null} THEN ${next} ELSE ${siteDomains.nextCheckAt} END`,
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

  /** Does the work of the claims that are due, each in one run at a time. */
  const takeDue = Effect.fnUntraced(function* <E, R>(
    claims: SQL | undefined,
    limit: number,
    work: (claim: Claim) => Effect.Effect<void, E, R>,
  ) {
    const now = new Date();
    const due = and(
      claims,
      lte(siteDomains.nextCheckAt, now),
      or(isNull(siteDomains.busyUntil), lte(siteDomains.busyUntil, now)),
    );
    const waiting = yield* database.query(() =>
      db
        .select({ id: siteDomains.id })
        .from(siteDomains)
        .where(due)
        .orderBy(asc(siteDomains.nextCheckAt))
        .limit(limit),
    );

    yield* Effect.forEach(
      waiting,
      ({ id }) =>
        onItsOwn(
          Effect.gen(function* () {
            const [claim] = yield* database.query(() =>
              db
                .update(siteDomains)
                .set({ busyUntil: new Date(now.getTime() + lease) })
                .where(and(eq(siteDomains.id, id), due))
                .returning(),
            );

            if (claim) {
              yield* work(claim);
            }
          }),
        ),
      { concurrency: 4, discard: true },
    );
  });

  /**
   * Removes the domains sites let go of from Cloudflare, connects the ones
   * that were proven, checks that the rest still are, and looks for the
   * records of the ones that nobody proved yet.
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

    yield* takeDue(ne(siteDomains.status, 'unproven'), perRun, (claim) =>
      tend(client, claim),
    );
    // On their own, so that no number of them keeps the ones above waiting.
    yield* takeDue(
      and(eq(siteDomains.status, 'unproven'), claimIsOpen),
      lookingPerRun,
      proveClaim,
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
