import type { Database as DatabaseClient } from '@texivora/database';
import {
  applications,
  siteDomains,
  systemEvents,
} from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { and, eq, ne, type SQL, sql } from 'drizzle-orm';
import { Effect } from 'effect';
import { Database } from './database';
import { readDomainProof } from './domain-proof';
import { Execution } from './execution';
import { Hostnames } from './hostnames';

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

export type Claim = typeof siteDomains.$inferSelect;

/** Whether a claim's site can still be served: its app and workspace exist. */
export const claimIsOpen = sql`EXISTS (SELECT 1 FROM part_targets JOIN project_parts ON project_parts.id = part_targets.part_id JOIN applications ON applications.id = part_targets.application_id JOIN workspaces ON workspaces.id = applications.workspace_id WHERE part_targets.id = site_domains.target_id AND project_parts.archived_at IS NULL AND workspaces.deleted_at IS NULL)`;

/** How often the record of a domain nobody proved yet is looked for. */
export function lookingPace({ createdAt }: Claim, now = Date.now()) {
  const waited = now - createdAt.getTime();

  // Someone is likely still at their DNS provider.
  if (waited < hour) {
    return { often: true, next: minute / 2 };
  }

  if (waited < day) {
    return { often: false, next: 10 * minute };
  }

  return { often: false, next: waited < 30 * day ? 6 * hour : null };
}

/** Records a new status for the claims that match, in the same batch. */
export function statusEvent(
  db: DatabaseClient,
  executionId: string,
  claims: SQL | undefined,
  status: Claim['status'],
  reason: string,
) {
  return db.insert(systemEvents).select(
    db
      .select({
        id: sql<string>`${crypto.randomUUID()}`.as('id'),
        workspaceId: applications.workspaceId,
        applicationId: applications.id,
        operation: sql<string>`${`site_domain.${status}`}`.as('operation'),
        reason: sql<string>`${reason}`.as('reason'),
        executionId: sql<string>`${executionId}`.as('execution_id'),
        createdAt: sql<Date>`unixepoch() * 1000`.as('created_at'),
      })
      .from(siteDomains)
      .innerJoin(applications, eq(applications.id, siteDomains.applicationId))
      .where(claims),
  );
}

/**
 * Looks for a claim's record, and gives the domain to its site once it is
 * there. A site that proved the domain before keeps it while its own record
 * still stands; otherwise it stops holding the domain in the same write.
 */
export const makeProveClaim = Effect.gen(function* () {
  const database = yield* Database;
  const execution = yield* Execution;
  const { target } = yield* Hostnames;
  const { db } = database;

  /** Keeps what a look found, and when to look again. */
  function keep(claim: Claim, proof: NonNullable<Claim['proof']>) {
    const now = Date.now();
    const { next } = lookingPace(claim, now);

    return database.query(() =>
      db
        .update(siteDomains)
        .set({
          proof,
          checkedAt: new Date(now),
          nextCheckAt: next === null ? null : new Date(now + next),
          busyUntil: null,
        })
        .where(
          and(eq(siteDomains.id, claim.id), eq(siteDomains.status, 'unproven')),
        ),
    );
  }

  return Effect.fnUntraced(function* (claim: Claim) {
    const { id, domain, code } = claim;
    const proof = yield* readDomainProof(domain, code, target);

    if (proof !== 'found') {
      yield* keep(claim, proof);

      return;
    }

    const [holder] = yield* database.query(() =>
      db
        .select()
        .from(siteDomains)
        .where(
          and(
            eq(siteDomains.domain, domain),
            ne(siteDomains.status, 'unproven'),
            ne(siteDomains.id, id),
          ),
        ),
    );

    if (
      holder &&
      (yield* readDomainProof(holder.domain, holder.code, target)) !== 'missing'
    ) {
      yield* keep(claim, 'held');

      return;
    }

    const held = and(
      eq(siteDomains.id, holder?.id ?? id),
      ne(siteDomains.status, 'unproven'),
    );
    const now = new Date();

    yield* database
      .commit(
        // Someone else may have proven it since, and then nothing changes.
        sql`EXISTS (SELECT 1 FROM site_domains WHERE id = ${id} AND status = 'unproven' AND ${claimIsOpen}) AND NOT EXISTS (SELECT 1 FROM site_domains WHERE domain = ${domain} AND status <> 'unproven' AND id <> ${holder?.id ?? id})`,
        [
          statusEvent(db, execution.id, held, 'unproven', 'proven_elsewhere'),
          db
            .update(siteDomains)
            .set({ status: 'unproven', proof: null })
            .where(held),
          statusEvent(
            db,
            execution.id,
            eq(siteDomains.id, id),
            'connecting',
            'code_found',
          ),
          db
            .update(siteDomains)
            .set({
              status: 'connecting',
              proof: 'found',
              checkedAt: now,
              provenAt: now,
              nextCheckAt: now,
              busyUntil: null,
            })
            .where(eq(siteDomains.id, id)),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => keep(claim, 'held'),
        ),
      );
  });
});
