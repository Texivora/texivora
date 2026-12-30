import { useQuery } from '@tanstack/react-query';
import { releasesQueryOptions, siteUrl } from '../-utils/releases';
import { useProjectPermission } from './project-access';

/** Where a site opens, for people who can publish it. */
export function useSiteAddress(projectId: string, partId: string) {
  const canPublish = useProjectPermission('workspace.publishSite');
  const { data: site } = useQuery({
    ...releasesQueryOptions(projectId, partId),
    enabled: canPublish,
  });

  return site?.sitesUrl && site.siteSlug
    ? new URL(siteUrl(site.sitesUrl, site.siteSlug)).host
    : null;
}
