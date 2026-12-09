import { listReleases } from '../../../../server/functions';

export function releasesQueryOptions(projectId: string) {
  return {
    queryKey: ['releases', projectId],
    queryFn: () => listReleases({ data: { projectId } }),
    staleTime: 0,
  };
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
