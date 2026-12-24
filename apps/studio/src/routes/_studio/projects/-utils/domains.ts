import { queryOptions } from '@tanstack/react-query';
import { listDomains } from '../../../../server/functions';

/** A site's domain as its project sees it. */
export type SiteDomain = Awaited<
  ReturnType<typeof listDomains>
>['domains'][number];

/** How often to look again while the scheduled checks may change a domain. */
const changingInterval = 15_000;

export function domainsKey(projectId: string, partId: string) {
  return ['domains', projectId, partId];
}

/** A Web app's own domains, and the host they have to point at. */
export function domainsQueryOptions(projectId: string, partId: string) {
  return queryOptions({
    queryKey: domainsKey(projectId, partId),
    queryFn: () => listDomains({ data: { projectId, partId } }),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data?.domains.some(
        ({ status }) => status === 'connecting' || status === 'failing',
      )
        ? changingInterval
        : false,
  });
}
