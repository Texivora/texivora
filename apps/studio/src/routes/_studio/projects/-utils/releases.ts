import { listReleases } from '../../../../server/functions';

export function releasesQueryOptions(projectId: string) {
  return {
    queryKey: ['releases', projectId],
    queryFn: () => listReleases({ data: { projectId } }),
    staleTime: 0,
  };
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
