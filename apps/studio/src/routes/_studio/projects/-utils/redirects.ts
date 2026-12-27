import { queryOptions } from '@tanstack/react-query';
import { listRedirects } from '../../../../server/functions';

export function redirectsKey(projectId: string, partId: string) {
  return ['redirects', projectId, partId];
}

/** Where a Web app's site sends addresses it has no page at. */
export function redirectsQueryOptions(projectId: string, partId: string) {
  return queryOptions({
    queryKey: redirectsKey(projectId, partId),
    queryFn: () => listRedirects({ data: { projectId, partId } }),
  });
}
