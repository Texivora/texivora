import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { useProjectPermission } from '../../-hooks/project-access';
import { usePublishSite } from '../../-hooks/publish-site';
import { domainsQueryOptions, isServed } from '../../-utils/domains';
import { pagesQueryOptions } from '../../-utils/pages';
import {
  hasUnpublishedChanges,
  releasesQueryOptions,
  siteUrl,
} from '../../-utils/releases';
import { themeQueryOptions } from '../../-utils/theme';
import { PublishChanges } from './publish-changes';
import { PublishForm } from './publish-form';
import { SiteAddress } from './site-address';
import { SiteLinks } from './site-links';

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
  const canManage = useProjectPermission('manage');
  const publish = usePublishSite(partId);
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

  if (
    releases.isPending ||
    pages.isPending ||
    theme.isPending ||
    domains.isLoading
  ) {
    return (
      <p className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Spinner /> Loading
      </p>
    );
  }

  if (releases.isError || pages.isError || theme.isError) {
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

  const {
    autoPublish,
    live,
    liveReleaseId,
    siteSlug: address,
    sitesUrl,
    total,
    variablesChanged,
  } = releases.data;

  if (!sitesUrl) {
    return (
      <p className='text-sm text-muted-foreground'>
        Publishing is not available in this Studio.
      </p>
    );
  }

  const connected = domains.data?.domains.filter(isServed) ?? [];
  const [own] = connected;
  const changed =
    !live ||
    variablesChanged ||
    hasUnpublishedChanges(
      { pages: pages.data, themeRevision: theme.data.revision },
      live,
    );

  return (
    <div className='min-w-0 space-y-4'>
      {address && (
        <SiteAddress
          url={own ? `https://${own.domain}` : siteUrl(sitesUrl, address)}
          live={!!liveReleaseId}
        />
      )}
      {liveReleaseId ? (
        <PublishChanges
          partId={partId}
          changed={changed}
          autoPublish={autoPublish}
        />
      ) : (
        <PublishForm
          projectName={projectName}
          address={address}
          sitesUrl={sitesUrl}
          pending={publish.isPending}
          onPublish={publish.mutateAsync}
        />
      )}
      {address && (
        <SiteLinks
          partId={partId}
          releases={total}
          domains={domains.data?.available ? connected.length : undefined}
        />
      )}
    </div>
  );
}
