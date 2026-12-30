import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { useProjectPermission } from '../../-hooks/project-access';
import { domainsQueryOptions, isServed } from '../../-utils/domains';
import { pagesQueryOptions } from '../../-utils/pages';
import { releasesQueryOptions } from '../../-utils/releases';
import { themeQueryOptions } from '../../-utils/theme';
import { SiteLinks } from './site-links';
import { SitePublishing } from './site-publishing';
import { SitePublishingSkeleton } from './site-publishing-skeleton';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What publishing needs day to day. The rest has its own pages. */
export function PublishPanel({
  projectName,
  partId,
}: {
  projectName: string;
  partId: string;
}) {
  const { projectId } = projectRoute.useParams();
  const canManage = useProjectPermission('workspace.setSiteAddress');
  const releases = useQuery(releasesQueryOptions(projectId, partId));
  // Fresh revisions, so a page saved a moment ago counts as a change.
  const pages = useQuery({
    ...pagesQueryOptions(projectId, partId),
    staleTime: 0,
  });
  // A saved theme is a change to publish too.
  const theme = useQuery({ ...themeQueryOptions(projectId), staleTime: 0 });
  const domains = useQuery({
    ...domainsQueryOptions(projectId, partId),
    enabled: canManage,
  });

  const loading =
    releases.isPending ||
    pages.isPending ||
    theme.isPending ||
    domains.isLoading;

  if (!loading && (releases.isError || pages.isError || theme.isError)) {
    return (
      <div role='alert' className='space-y-2 text-sm'>
        <p>Unable to load publishing for this project.</p>
        <Button
          size='sm'
          variant='outline'
          className='cursor-pointer'
          onClick={() => {
            void releases.refetch();
            void pages.refetch();
            void theme.refetch();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }

  if (!loading && !releases.data?.sitesUrl) {
    return (
      <p className='text-sm text-muted-foreground'>
        Publishing is not available in this Studio.
      </p>
    );
  }

  const connected = domains.data?.domains.filter(isServed) ?? [];

  return (
    <div className='min-w-0 space-y-4'>
      {!loading && releases.data && pages.data && theme.data ? (
        <SitePublishing
          projectName={projectName}
          partId={partId}
          site={releases.data}
          saved={{ pages: pages.data, themeRevision: theme.data.revision }}
          domain={connected[0]?.domain}
        />
      ) : (
        <SitePublishingSkeleton />
      )}
      {/* The same links while it loads, so that one in focus stays so. */}
      {(loading || releases.data?.siteSlug || domains.data?.available) && (
        <SiteLinks
          partId={partId}
          releases={releases.data?.total}
          domains={domains.data?.available ? connected.length : undefined}
        />
      )}
    </div>
  );
}
