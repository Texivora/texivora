import {
  auditEvents,
  partTargets,
  projectParts,
  siteDomains,
} from '@texivora/database/schema';
import { AccessDeniedError, SiteDomainError } from '@texivora/kernel';
import { customDomain, domainProof } from '@texivora/kernel/domains';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { readDomainProof } from './domain-proof';
import { Execution } from './execution';
import { parseInput } from './input';
import { hasProjectPermission } from './ownership';

const hour = 60 * 60 * 1000;
const domainsPerProject = 10;
/** How often a project's domains can be looked up in an hour. */
const checksPerHour = 60;

/** A claim as its project sees it, with the record that proves it. */
function shown(claim: typeof siteDomains.$inferSelect) {
  return {
    id: claim.id,
    domain: claim.domain,
    status: claim.status,
    checkedAt: claim.checkedAt,
    record: domainProof(claim.domain, claim.code),
  };
}

const makeDomains = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  /** One audited step in a project, as a statement to commit. */
  function audit(
    actorId: string,
    project: { id: string; workspaceId: string },
    operation: `site_domain.${'added' | 'checked' | 'proven' | 'removed'}`,
  ) {
    return db.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actorId,
      workspaceId: project.workspaceId,
      applicationId: project.id,
      operation,
      executionId: execution.id,
    });
  }

  const requireClaim = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    const [claim] = yield* database.query(() =>
      db
        .select()
        .from(siteDomains)
        .where(
          and(eq(siteDomains.id, id), eq(siteDomains.applicationId, projectId)),
        ),
    );

    if (!claim) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return claim;
  });

  /** The domains of one of the project's sites, oldest first. */
  const listDomains = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    yield* applications.requireApplication(projectId, 'design');
    const claims = yield* database.query(() =>
      db
        .select({ claim: siteDomains })
        .from(siteDomains)
        .innerJoin(partTargets, eq(partTargets.id, siteDomains.targetId))
        .where(
          and(
            eq(siteDomains.applicationId, projectId),
            eq(partTargets.partId, partId),
          ),
        )
        .orderBy(asc(siteDomains.createdAt), asc(siteDomains.id)),
    );

    return claims.map(({ claim }) => shown(claim));
  });

  /**
   * Claims a domain for a site. It reserves nothing and says nothing about
   * others who claimed it. Claiming it again gives the claim there already is.
   */
  const addDomain = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'manage');
    const domain = yield* parseInput(customDomain, input);
    const [target] = yield* database.query(() =>
      db
        .select({ id: partTargets.id })
        .from(partTargets)
        .innerJoin(projectParts, eq(projectParts.id, partTargets.partId))
        .where(
          and(
            eq(partTargets.applicationId, projectId),
            eq(partTargets.partId, partId),
            eq(partTargets.platform, 'site'),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (!target) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const [current] = yield* database.query(() =>
      db
        .select()
        .from(siteDomains)
        .where(
          and(
            eq(siteDomains.targetId, target.id),
            eq(siteDomains.domain, domain),
          ),
        ),
    );

    if (current) {
      return shown(current);
    }

    const id = crypto.randomUUID();

    yield* database
      .commit(
        sql`${hasProjectPermission(actor.id, projectId, 'manage')} AND (SELECT count(*) FROM site_domains WHERE application_id = ${projectId}) < ${domainsPerProject}`,
        [
          db.insert(siteDomains).values({
            id,
            applicationId: projectId,
            targetId: target.id,
            domain,
            code: crypto.randomUUID().replaceAll('-', ''),
          }),
          audit(actor.id, project, 'site_domain.added'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Permission was checked above, so the guard failed on the limit.
          () => Effect.fail(new SiteDomainError({ reason: 'domains' })),
        ),
      );

    return shown(yield* requireClaim(projectId, id));
  });

  /**
   * Looks up a claim's record, and gives the domain to its site once it is
   * there. A site that proved the domain before keeps it while its own code
   * still stands; otherwise it stops holding the domain in the same write.
   */
  const checkDomain = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'manage');
    const claim = yield* requireClaim(projectId, id);
    const manages = hasProjectPermission(actor.id, projectId, 'manage');

    yield* database
      .commit(
        sql`${manages} AND (SELECT count(*) FROM audit_events WHERE workspace_id = ${project.workspaceId} AND application_id = ${projectId} AND created_at > ${Date.now() - hour} AND operation = 'site_domain.checked') < ${checksPerHour}`,
        [
          db
            .update(siteDomains)
            .set({ checkedAt: new Date() })
            .where(eq(siteDomains.id, id)),
          audit(actor.id, project, 'site_domain.checked'),
        ],
      )
      .pipe(
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          // Permission was checked above, so the guard failed on the limit.
          () => Effect.fail(new SiteDomainError({ reason: 'checks' })),
        ),
      );

    const proof = yield* readDomainProof(claim.domain, claim.code);

    if (proof !== 'found' || claim.status !== 'unproven') {
      return { ...shown(yield* requireClaim(projectId, id)), proof };
    }

    const [holder] = yield* database.query(() =>
      db
        .select()
        .from(siteDomains)
        .where(
          and(
            eq(siteDomains.domain, claim.domain),
            ne(siteDomains.status, 'unproven'),
            ne(siteDomains.id, id),
          ),
        ),
    );

    if (
      holder &&
      (yield* readDomainProof(holder.domain, holder.code)) !== 'missing'
    ) {
      return { ...shown(claim), proof: 'held' as const };
    }

    // Someone else may have proven it since, and then nothing changes here.
    const taken = yield* database
      .commit(
        sql`${manages} AND EXISTS (SELECT 1 FROM site_domains WHERE id = ${id} AND status = 'unproven') AND NOT EXISTS (SELECT 1 FROM site_domains WHERE domain = ${claim.domain} AND status <> 'unproven' AND id <> ${holder?.id ?? id})`,
        [
          db
            .update(siteDomains)
            .set({ status: 'unproven' })
            .where(eq(siteDomains.id, holder?.id ?? id)),
          db
            .update(siteDomains)
            .set({ status: 'connecting' })
            .where(eq(siteDomains.id, id)),
          audit(actor.id, project, 'site_domain.proven'),
        ],
      )
      .pipe(
        Effect.as(false),
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.succeed(true),
        ),
      );

    return {
      ...shown(yield* requireClaim(projectId, id)),
      proof: taken ? ('held' as const) : proof,
    };
  });

  const removeDomain = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'manage');
    yield* requireClaim(projectId, id);

    yield* database.commit(
      hasProjectPermission(actor.id, projectId, 'manage'),
      [
        db.delete(siteDomains).where(eq(siteDomains.id, id)),
        audit(actor.id, project, 'site_domain.removed'),
      ],
    );
  });

  return { addDomain, checkDomain, listDomains, removeDomain };
});

/** The domains people connect to their published sites. */
export class Domains extends Context.Service<Domains>()(
  '@texivora/backend/Domains',
  { make: makeDomains },
) {
  static layer = Layer.effect(Domains, Domains.make);
}
