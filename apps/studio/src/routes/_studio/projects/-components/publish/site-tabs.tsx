import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { useProjectPermission } from '../../-hooks/project-access';
import { domainsQueryOptions } from '../../-utils/domains';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const tab = {
  className: 'rounded-md px-2 py-1 hover:text-foreground',
  activeProps: { className: 'bg-accent text-foreground' },
  inactiveProps: { className: 'font-normal text-muted-foreground' },
};

/** Names a site's pages, Releases and Domains, and moves between them. */
export function SiteTabs() {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const canManage = useProjectPermission('manage');
  const domains = useQuery({
    ...domainsQueryOptions(projectId, partId ?? ''),
    enabled: canManage && !!partId,
  });

  if (!partId || !canManage || !domains.data?.available) {
    return 'Releases';
  }

  const params = { projectId, partId };

  return (
    <span className='-ml-2 flex gap-1'>
      <Link
        to='/projects/$projectId/apps/$partId/releases'
        params={params}
        {...tab}
      >
        Releases
      </Link>
      <Link
        to='/projects/$projectId/apps/$partId/domains'
        params={params}
        {...tab}
      >
        Domains
      </Link>
    </span>
  );
}
