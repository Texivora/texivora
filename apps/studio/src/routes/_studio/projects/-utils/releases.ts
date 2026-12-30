import { queryOptions } from '@tanstack/react-query';
import { releaseSiteLabel } from '@texivora/kernel';
import {
  listReleases,
  publishSavedSite,
  readRelease,
  type savePage,
} from '../../../../server/functions';
import { notify } from '../../-utils/notify';

/** An app's releases, with how its site is published. */
export type SiteReleases = Awaited<ReturnType<typeof listReleases>>;

/** One release as the release lists show it. */
export type ReleaseSummary = SiteReleases['releases'][number];

/** As many releases as the server lists at once, as the releases list shows. */
export const allReleases = 500;

/**
 * How a Web app's site stands, with its newest release, or with all of them
 * (up to the server's limit) for the releases page.
 */
export function releasesQueryOptions(
  projectId: string,
  partId: string,
  limit = 1,
) {
  return queryOptions({
    queryKey: ['releases', projectId, partId, limit],
    queryFn: () => listReleases({ data: { projectId, partId, limit } }),
    staleTime: 0,
  });
}

/** Every release list of a project's apps, to refresh after publishing changes. */
export function releasesKey(projectId: string) {
  return ['releases', projectId];
}

/**
 * A release's published files. They change only when it shows live data,
 * which is read again each time the release is opened.
 */
export function releaseFilesQueryOptions(
  projectId: string,
  partId: string,
  release: Pick<ReleaseSummary, 'id' | 'liveData'>,
) {
  return queryOptions({
    queryKey: ['release-files', projectId, partId, release.id],
    queryFn: () =>
      readRelease({ data: { projectId, partId, releaseId: release.id } }),
    staleTime: release.liveData ? 0 : Number.POSITIVE_INFINITY,
  });
}

/** The address that serves one release, or undefined when it has none. */
export function releaseUrl(
  pattern: string,
  siteSlug: string,
  releaseNumber: number,
) {
  const label = releaseSiteLabel(siteSlug, releaseNumber);

  return label ? siteUrl(pattern, label) : undefined;
}

const offered = new Set<string>();

/**
 * Whether to offer publishing after a save, once per project: true the first
 * time it is asked for a project in this browser. Without browser storage it
 * still asks only once per session.
 */
export function offerPublishing(projectId: string) {
  const key = `texivora:publish-offered:${projectId}`;

  if (offered.has(projectId)) {
    return false;
  }

  offered.add(projectId);

  try {
    if (localStorage.getItem(key)) {
      return false;
    }

    localStorage.setItem(key, '1');
  } catch {
    // Private windows can refuse storage; the session set still applies.
  }

  return true;
}

/** A published site's address from the `{slug}` pattern Studio is given. */
export function siteUrl(pattern: string, siteSlug: string) {
  return pattern.replace('{slug}', siteSlug);
}

/**
 * Whether the saved pages and theme differ from the live release: a page was
 * added, removed or saved again, or the theme was saved, since it was
 * published. Releases from before themes have no theme revision.
 */
export function hasUnpublishedChanges(
  saved: { pages: { id: string; revision: number }[]; themeRevision: number },
  live: {
    pages: { pageId: string; revision: number }[];
    themeRevision: number | null;
  },
) {
  const published = new Map(
    live.pages.map((page) => [page.pageId, page.revision]),
  );

  return (
    saved.themeRevision !== live.themeRevision ||
    saved.pages.length !== published.size ||
    saved.pages.some((page) => published.get(page.id) !== page.revision)
  );
}

/** What publishing a site by itself did, after something was saved. */
type AutoPublished = NonNullable<
  Awaited<ReturnType<typeof savePage>>['autoPublish']
>;

/**
 * Publishes an app if it does that by itself, for a change that is saved
 * already, whatever becomes of the site.
 */
export function publishAfterSave(projectId: string, partId: string) {
  return publishSavedSite({ data: { projectId, partId } }).catch(() => ({
    published: false as const,
    message: 'The site could not be published.',
  }));
}

/** Says it for each site, after what happened to the change itself. */
export function tellPublished(
  saved: string,
  outcomes: readonly AutoPublished[],
) {
  for (const outcome of outcomes) {
    if (outcome.published) {
      notify.success(
        `${saved} and published`,
        `Release #${outcome.releaseNumber} is live.`,
      );
    } else {
      notify.error(`${saved}, but the site was not published`, outcome.message);
    }
  }
}
