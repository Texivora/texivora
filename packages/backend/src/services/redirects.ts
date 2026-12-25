import {
  auditEvents,
  partTargets,
  projectPages,
  projectParts,
  siteRedirects,
} from '@texivora/database/schema';
import {
  AccessDeniedError,
  maximumRedirects,
  redirectLoops,
  SiteRedirectError,
  siteRedirect,
} from '@texivora/kernel';
import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { hasProjectPermission } from './ownership';

/** A redirect as someone entered it, or what is wrong with it. */
function readRedirect(input: unknown) {
  const result = siteRedirect.safeParse(input);

  return result.success
    ? Effect.succeed(result.data)
    : Effect.fail(
        new SiteRedirectError({
          reason: 'invalid',
          problem: result.error.issues[0]!.message,
        }),
      );
}

const makeRedirects = Effect.gen(function* () {
  const database = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const { db } = database;

  /** One audited step in a project, as a statement to commit. */
  function audit(
    actorId: string,
    project: { id: string; workspaceId: string },
    operation: `site_redirect.${'saved' | 'removed'}`,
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

  /** The site of one of the project's apps, while the app is not archived. */
  const requireSite = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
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

    return site ?? (yield* Effect.fail(new AccessDeniedError(undefined)));
  });

  const redirectsOf = Effect.fnUntraced(function* (targetId: string) {
    return yield* database.query(() =>
      db
        .select({ source: siteRedirects.source, target: siteRedirects.target })
        .from(siteRedirects)
        .where(eq(siteRedirects.targetId, targetId))
        .orderBy(asc(siteRedirects.source)),
    );
  });

  /** A site's redirects, by their old address. */
  const listRedirects = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
  ) {
    yield* applications.requireApplication(projectId, 'design');
    const site = yield* requireSite(projectId, partId);

    return yield* redirectsOf(site.id);
  });

  /**
   * Adds a redirect, in place of the one the same old address has. It works
   * at once, since a site looks for it only where it has no page.
   */
  const saveRedirect = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    input: unknown,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const redirect = yield* readRedirect(input);
    const site = yield* requireSite(projectId, partId);
    const [saved, pages] = yield* Effect.all(
      [
        redirectsOf(site.id),
        database.query(() =>
          db
            .select({ slug: projectPages.slug })
            .from(projectPages)
            .where(
              and(
                eq(projectPages.partId, partId),
                isNotNull(projectPages.slug),
                isNull(projectPages.deletedAt),
              ),
            ),
        ),
      ],
      { concurrency: 'unbounded' },
    );
    const others = saved.filter(({ source }) => source !== redirect.source);

    if (others.length >= maximumRedirects) {
      return yield* Effect.fail(new SiteRedirectError({ reason: 'limit' }));
    }

    const addresses = new Set(pages.map(({ slug }) => `/${slug}`));

    // An item has its page one part below the page made for each item.
    const isPage = (path: string) =>
      path === '/' ||
      addresses.has(path) ||
      addresses.has(path.slice(0, path.lastIndexOf('/')));

    if (redirectLoops(redirect, others, isPage)) {
      return yield* Effect.fail(new SiteRedirectError({ reason: 'loop' }));
    }

    yield* database.commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND (SELECT count(*) FROM site_redirects WHERE target_id = ${site.id} AND source <> ${redirect.source}) < ${maximumRedirects}`,
      [
        db
          .insert(siteRedirects)
          .values({ targetId: site.id, ...redirect })
          .onConflictDoUpdate({
            target: [siteRedirects.targetId, siteRedirects.source],
            set: { target: redirect.target },
          }),
        audit(actor.id, project, 'site_redirect.saved'),
      ],
    );

    return redirect;
  });

  const removeRedirect = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    source: string,
  ) {
    const actor = yield* Actor;
    const project = yield* applications.requireApplication(projectId, 'design');
    const site = yield* requireSite(projectId, partId);

    yield* database.commit(
      hasProjectPermission(actor.id, projectId, 'design'),
      [
        db
          .delete(siteRedirects)
          .where(
            and(
              eq(siteRedirects.targetId, site.id),
              eq(siteRedirects.source, source),
            ),
          ),
        audit(actor.id, project, 'site_redirect.removed'),
      ],
    );
  });

  return { listRedirects, removeRedirect, saveRedirect };
});

/** Where published sites send visits to addresses they have no page at. */
export class Redirects extends Context.Service<Redirects>()(
  '@texivora/backend/Redirects',
  { make: makeRedirects },
) {
  static layer = Layer.effect(Redirects, Redirects.make);
}
