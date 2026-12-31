import { useQuery } from '@tanstack/react-query';
import { releasesQueryOptions, siteUrl } from '../-utils/releases';
import { useProjectPermission } from './project-access';

/** Where a site opens, like `https://site.example`, for people who can publish it. */
export function useSiteOrigin(projectId: string, partId: string) {
  const canPublish = useProjectPermission('workspace.publishSite');
  const { data: site } = useQuery({
    ...releasesQueryOptions(projectId, partId),
    enabled: canPublish,
  });

  return site?.sitesUrl && site.siteSlug
    ? new URL(siteUrl(site.sitesUrl, site.siteSlug)).origin
    : null;
}

/** The same without its protocol, for people to read. */
export function useSiteAddress(projectId: string, partId: string) {
  const origin = useSiteOrigin(projectId, partId);

  return origin && new URL(origin).host;
}
