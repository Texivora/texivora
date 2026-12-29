import {
  auditEvents,
  partTargets,
  projectParts,
  siteDomains,
} from '@texivora/database/schema';
import { AccessDeniedError, SiteDomainError } from '@texivora/kernel';
import {
  customDomain,
  domainPointer,
  domainProof,
  isBareDomain,
} from '@texivora/kernel/domains';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { describeProvider } from './dns-providers';
import { type Claim, lookingPace, makeProveClaim } from './domain-claims';
import { readDnsProvider } from './domain-proof';
import { grace } from './domain-upkeep';
import { Execution } from './execution';
import { Hostnames } from './hostnames';
import { isInProject } from './ownership';

const hour = 60 * 60 * 1000;
const domainsPerProject = 10;
/** How often a project's domains can be looked up in an hour. */
const checksPerHour = 60;

/** The domain someone entered, or why it can't be connected. */
function readDomain(input: unknown) {
  const result = customDomain.safeParse(input);

  if (result.success) {
    return Effect.succeed(result.data);
  }

  const ours = result.error.issues.some(
    (issue) => issue.code === 'custom' && issue.params?.['reason'] === 'ours',
  );

  return Effect.fail(
    new SiteDomainError({ reason: ours ? 'ours' : 'invalid' }),
  );
}

/** How often a claim's record is looked for while nobody proved it. */
function checksOf(claim: Claim) {
  if (!claim.nextCheckAt) {
    return 'stopped' as const;
  }

  return lookingPace(claim).often ? ('often' as const) : ('sometimes' as const);
}

/** A claim as its project sees it, with the records that prove it. */
function shown(claim: Claim, target: string) {
  return {
    id: claim.id,
    domain: claim.domain,
    status: claim.status,
    /** What the last look for its record found, if there was one. */
    proof: claim.proof,
    checks: checksOf(claim),
    provider: describeProvider(claim.provider),
    pointer: domainPointer(claim.domain, claim.code, target),
    /** For a domain whose CNAME record can't be seen from outside. */
    record: domainProof(claim.domain, claim.code),
    bare: isBareDomain(claim.domain),
    /** When its site loses it, while its code is gone from DNS. */
    keptUntil: claim.missingSince
      ? new Date(claim.missingSince.getTime() + grace)
      : null,
  };
}

const makeDomains = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const { target, missing } = yield* Hostnames;
  const proveClaim = yield* makeProveClaim;
  const { db } = database;

  /** One audited step in a project, as a statement to commit. */
  function audit(
    actorId: string,
    project: { id: string; workspaceId: string },
    operation: `site_domain.${'added' | 'checked' | 'removed'}`,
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

  /** A site's own claim on a domain, if it has one. */
  const findClaim = Effect.fnUntraced(function* (
    targetId: string,
    domain: string,
  ) {
    const [claim] = yield* database.query(() =>
      db
        .select()
        .from(siteDomains)
        .where(
          and(
            eq(siteDomains.targetId, targetId),
            eq(siteDomains.domain, domain),
          ),
        ),
    );

    return claim;
  });

  /** The host that domains point at, without which there are none. */
  const requireTarget = Effect.fnUntraced(function* () {
    return target ?? (yield* Effect.fail(new AccessDeniedError(undefined)));
  });

  /**
   * The domains of one of the project's sites, oldest first, whether this
   * Studio can connect any, and whether the site was and is published. Who
   * looks after its domains may not see its releases.
   */
  const listDomains = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    yield* applications.requireApplication(projectId, {
      anyOf: ['workspace.setSiteAddress', 'workspace.publishSite'],
    });
    const [site] = yield* database.query(() =>
      db
        .select({
          slug: partTargets.siteSlug,
          liveReleaseId: partTargets.liveReleaseId,
        })
        .from(partTargets)
        .where(
          and(
            eq(partTargets.applicationId, projectId),
            eq(partTargets.partId, partId),
            eq(partTargets.platform, 'site'),
          ),
        ),
    );
    const published = {
      hasAddress: Boolean(site?.slug),
      isLive: Boolean(site?.liveReleaseId),
    };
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

    // Studio only leaves domains out, so the reason is for whoever runs it.
    if (!target) {
      execution.logger.domainsUnavailable(missing);

      return { available: false, domains: [], ...published };
    }

    return {
      available: true,
      domains: claims.map(({ claim }) => shown(claim, target)),
      ...published,
    };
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
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.setSiteAddress',
    );
    const pointsTo = yield* requireTarget();
    const domain = yield* readDomain(input);
    const [site] = yield* database.query(() =>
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

    if (!site) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const current = yield* findClaim(site.id, domain);

    if (current) {
      return shown(current, pointsTo);
    }

    const id = crypto.randomUUID();
    const provider = yield* readDnsProvider(domain);

    return yield* database
      .commit(
        sql`${isInProject(actor.id, projectId)} AND (SELECT count(*) FROM site_domains WHERE application_id = ${projectId}) < ${domainsPerProject}`,
        [
          db.insert(siteDomains).values({
            id,
            applicationId: projectId,
            targetId: site.id,
            domain,
            code: crypto.randomUUID().replaceAll('-', ''),
            provider: provider ?? null,
            nextCheckAt: new Date(),
          }),
          audit(actor.id, project, 'site_domain.added'),
        ],
      )
      .pipe(
        Effect.andThen(requireClaim(projectId, id)),
        Effect.catch((error) =>
          Effect.gen(function* () {
            // The same domain may have been added to this site meanwhile.
            const added = yield* findClaim(site.id, domain);

            if (added) {
              return added;
            }

            // Permission was checked above, so the guard failed on the limit.
            return yield* Effect.fail(
              error instanceof AccessDeniedError
                ? new SiteDomainError({ reason: 'domains' })
                : error,
            );
          }),
        ),
        Effect.map((claim) => shown(claim, pointsTo)),
      );
  });

  /** The app a claim is for, while it is not archived. */
  const requireActiveApp = Effect.fnUntraced(function* (
    projectId: string,
    targetId: string,
  ) {
    const [app] = yield* database.query(() =>
      db
        .select({ id: projectParts.id })
        .from(partTargets)
        .innerJoin(projectParts, eq(projectParts.id, partTargets.partId))
        .where(
          and(
            eq(partTargets.id, targetId),
            eq(partTargets.applicationId, projectId),
            isNull(projectParts.archivedAt),
          ),
        ),
    );

    if (!app) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    return app;
  });

  /**
   * Looks for a claim's record now instead of when it is due. The next
   * scheduled run looks at a proven one, which it also asks Cloudflare about.
   */
  const checkDomain = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.setSiteAddress',
    );
    const pointsTo = yield* requireTarget();
    const claim = yield* requireClaim(projectId, id);
    yield* requireActiveApp(projectId, claim.targetId);

    yield* database
      .commit(
        sql`${isInProject(actor.id, projectId)} AND (SELECT count(*) FROM audit_events WHERE workspace_id = ${project.workspaceId} AND application_id = ${projectId} AND created_at > ${Date.now() - hour} AND operation = 'site_domain.checked') < ${checksPerHour}`,
        [
          db
            .update(siteDomains)
            .set({ checkedAt: new Date(), nextCheckAt: new Date() })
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

    if (claim.status === 'unproven') {
      yield* proveClaim(claim);
    }

    return shown(yield* requireClaim(projectId, id), pointsTo);
  });

  const removeDomain = Effect.fnUntraced(function* (
    projectId: string,
    id: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(
      projectId,
      'workspace.setSiteAddress',
    );
    yield* requireClaim(projectId, id);

    yield* database.commit(isInProject(actor.id, projectId), [
      db.delete(siteDomains).where(eq(siteDomains.id, id)),
      audit(actor.id, project, 'site_domain.removed'),
    ]);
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
