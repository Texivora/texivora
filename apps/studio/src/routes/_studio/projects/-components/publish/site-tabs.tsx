import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { useEffect } from 'react';
import { loadViews } from '../../../../../lib/plugins';
import { useProjectPermission } from '../../-hooks/project-access';
import { useSiteScreens } from '../../-hooks/site-screens';
import { domainsQueryOptions } from '../../-utils/domains';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const tab = {
  className: 'rounded-md px-2 py-1 hover:text-foreground',
  activeProps: { className: 'bg-accent text-foreground' },
  inactiveProps: { className: 'font-normal text-muted-foreground' },
};

/** Names a site's pages, such as Releases, and moves between them. */
export function SiteTabs() {
  const { projectId } = projectRoute.useParams();
  const { partId } = useParams({ strict: false });
  const canPublish = useProjectPermission('workspace.publishSite');
  const canRedirect = useProjectPermission('workspace.editRedirects');
  const canManage = useProjectPermission('workspace.setSiteAddress');
  const screens = useSiteScreens(projectId);
  const domains = useQuery({
    ...domainsQueryOptions(projectId, partId ?? ''),
    enabled: canManage && !!partId,
  });

  // Opening one then shows how the plugin itself loads, and nothing before it.
  useEffect(() => {
    for (const { plugin } of screens) {
      void loadViews(plugin);
    }
  }, [screens]);

  if (!partId) {
    return 'Releases';
  }

  const params = { projectId, partId };

  return (
    <span className='-ml-2 flex gap-1'>
      {canPublish && (
        <Link
          to='/projects/$projectId/apps/$partId/releases'
          params={params}
          {...tab}
        >
          Releases
        </Link>
      )}
      {canManage && domains.data?.available && (
        <Link
          to='/projects/$projectId/apps/$partId/domains'
          params={params}
          {...tab}
        >
          Domains
        </Link>
      )}
      {canRedirect && (
        <Link
          to='/projects/$projectId/apps/$partId/redirects'
          params={params}
          {...tab}
        >
          Redirects
        </Link>
      )}
      {screens.map(({ id, key, value }) => (
        <Link
          key={id}
          to='/projects/$projectId/apps/$partId/site/$screen'
          params={{ ...params, screen: key }}
          {...tab}
        >
          {value.title}
        </Link>
      ))}
    </span>
  );
}
