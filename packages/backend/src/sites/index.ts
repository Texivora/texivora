import type { PageVisit } from '@texivora/kernel';
import { Effect, Layer } from 'effect';
import { Database } from '../services/database';
import { PublishedQueries } from '../services/published-queries';
import { SitePages } from '../services/site-pages';
import { SiteStorage } from '../services/site-storage';

/**
 * What the sites Worker uses: rendering one page of a release for a visit.
 * Visitors are anonymous, so nothing here acts for a person, and nothing
 * else of the backend may be exported.
 */
export function renderVisit(
  env: { DB: D1Database; SITES: R2Bucket },
  release: { projectId: string; releaseId: string },
  visit: PageVisit,
  /** The name of the data to render it from; see `requestPages`. */
  dataName: string,
) {
  const platform = Layer.mergeAll(
    Database.layer(env.DB),
    SiteStorage.layer(env.SITES),
  );

  return Effect.runPromise(
    SitePages.use((pages) =>
      pages.renderVisit(release.projectId, release.releaseId, visit, dataName),
    ).pipe(
      Effect.provide(
        SitePages.layer.pipe(
          Layer.provide(PublishedQueries.layer),
          Layer.provide(platform),
        ),
      ),
    ),
  );
}
