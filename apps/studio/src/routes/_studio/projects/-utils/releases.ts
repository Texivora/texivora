import { releaseSiteLabel } from '@texivora/kernel';
import { listReleases, readRelease } from '../../../../server/functions';

/** One release as the release lists show it. */
export type ReleaseSummary = Awaited<
  ReturnType<typeof listReleases>
>['releases'][number];

/** How many releases the publish dialog lists before "View all". */
export const recentReleaseCount = 5;

/**
 * A Web app's newest releases: a few for the publish dialog, or all of them
 * (up to the server's limit) for the releases page.
 */
/** As many releases as the server lists at once, as the releases list shows. */
export const allReleases = 500;

export function releasesQueryOptions(
  projectId: string,
  partId: string,
  limit = recentReleaseCount,
) {
  return {
    queryKey: ['releases', projectId, partId, limit],
    queryFn: () => listReleases({ data: { projectId, partId, limit } }),
    staleTime: 0,
  };
}

/** Every release list of a project's apps, to refresh after publishing changes. */
export function releasesKey(projectId: string) {
  return ['releases', projectId];
}

/** A release's published files, which never change once published. */
export function releaseFilesQueryOptions(
  projectId: string,
  partId: string,
  releaseId: string,
) {
  return {
    queryKey: ['release-files', projectId, partId, releaseId],
    queryFn: () => readRelease({ data: { projectId, partId, releaseId } }),
    staleTime: Number.POSITIVE_INFINITY,
  };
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
 * Whether the saved pages differ from the live release: a page was added,
 * removed or saved again since it was published.
 */
export function hasUnpublishedChanges(
  pages: { id: string; revision: number }[],
  live: { pageId: string; revision: number }[],
) {
  const published = new Map(live.map((page) => [page.pageId, page.revision]));

  return (
    pages.length !== published.size ||
    pages.some((page) => published.get(page.id) !== page.revision)
  );
}
