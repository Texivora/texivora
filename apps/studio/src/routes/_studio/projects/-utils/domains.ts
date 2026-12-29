import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { listDomains } from '../../../../server/functions';
import { releasesKey } from './releases';

/** A site's domain as its project sees it. */
export type SiteDomain = Awaited<
  ReturnType<typeof listDomains>
>['domains'][number];

/** Whether a site opens at a domain while it is published. */
export function isServed({ status }: SiteDomain) {
  return status === 'live' || status === 'failing';
}

/** How often to look again while the scheduled checks may change a domain. */
const changingInterval = 15_000;

export function domainsKey(projectId: string, partId: string) {
  return ['domains', projectId, partId];
}

/** Reads what depends on which release of a site is live again. */
export function refreshSites(queryClient: QueryClient, projectId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: releasesKey(projectId) }),
    queryClient.invalidateQueries({ queryKey: ['domains', projectId] }),
  ]);
}

/** A Web app's own domains, and whether this Studio can connect any. */
export function domainsQueryOptions(projectId: string, partId: string) {
  return queryOptions({
    queryKey: domainsKey(projectId, partId),
    queryFn: () => listDomains({ data: { projectId, partId } }),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.domains.some(
        ({ status, checks }) =>
          status === 'connecting' ||
          status === 'failing' ||
          (status === 'unproven' && checks !== 'stopped'),
      )
        ? changingInterval
        : false,
  });
}
