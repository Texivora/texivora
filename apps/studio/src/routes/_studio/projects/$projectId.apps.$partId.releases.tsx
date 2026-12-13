import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Spinner } from '@texivora/ui/components/spinner';
import { SquareArrowOutUpRight } from 'lucide-react';
import { z } from 'zod';
import { useStudioTabs } from '../-components/tabs/state';
import { LiveDot } from './-components/live-dot';
import {
  ReleaseList,
  ReleaseListHeading,
  ReleaseListItem,
  ReleaseListLink,
  ReleaseListMeta,
  ReleaseListTitle,
} from './-components/release-list';
import { ReleasePreview } from './-components/release-preview';
import { allReleases, releasesQueryOptions } from './-utils/releases';

const releasesSearch = z.object({
  release: z.string().uuid().optional().catch(undefined),
  page: z
    .string()
    .regex(/^[a-z0-9/_.-]{1,200}$/)
    .optional()
    .catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/releases',
)({
  validateSearch: releasesSearch,
  loader: ({ context, params }) =>
    context.queryClient
      .ensureQueryData(
        releasesQueryOptions(params.projectId, params.partId, allReleases),
      )
      .catch(() => undefined),
  component: Releases,
});

function Releases() {
  const { projectId, partId } = Route.useParams();
  const { release: releaseId, page } = Route.useSearch();
  const tabs = useStudioTabs();
  const releases = useQuery(
    releasesQueryOptions(projectId, partId, allReleases),
  );

  if (releases.isPending) {
    return (
      <div className='flex h-full items-center justify-center'>
        <Spinner />
      </div>
    );
  }

  if (releases.isError) {
    return (
      <div role='alert' className='space-y-2 p-6 text-sm'>
        <p>Unable to load the releases of this app.</p>
        <Button size='sm' onClick={() => void releases.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const { liveReleaseId, siteSlug, sitesUrl, total } = releases.data;
  const selected =
    releases.data.releases.find((release) => release.id === releaseId) ??
    releases.data.live ??
    releases.data.releases[0];

  if (!selected) {
    return (
      <div className='flex h-full items-center justify-center p-8'>
        <div className='max-w-sm space-y-2 text-center'>
          <h2 className='text-lg font-semibold'>No releases yet</h2>
          <p className='text-sm text-muted-foreground'>
            Each time this app is published, the release is kept here so you can
            look back at it or make it live again.
          </p>
          <Button size='sm' asChild>
            <Link
              to='.'
              search={(previous) => ({ ...previous, panel: 'publish' })}
            >
              Publish
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className='grid h-full min-h-0 grid-rows-[auto_1fr] md:grid-cols-[16rem_1fr] md:grid-rows-1'>
      <nav
        aria-labelledby='releases-heading'
        className='min-h-0 overflow-y-auto border-b p-2 max-md:max-h-48 md:border-r md:border-b-0'
      >
        <h1
          id='releases-heading'
          className='flex items-baseline justify-between px-3 py-2 text-sm font-semibold'
        >
          Releases
          <span className='text-xs font-normal text-muted-foreground'>
            {total}
          </span>
        </h1>
        <ReleaseList>
          {releases.data.releases.map((release) => (
            <ReleaseListItem key={release.id}>
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <ReleaseListLink
                    to='.'
                    search={(previous) => ({
                      ...previous,
                      release: release.id,
                      page: undefined,
                    })}
                    aria-current={
                      release.id === selected.id ? 'true' : undefined
                    }
                    data-selected={release.id === selected.id ? '' : undefined}
                  >
                    <ReleaseListHeading>
                      <ReleaseListTitle>
                        Release #{release.number}
                      </ReleaseListTitle>
                      {release.id === liveReleaseId && (
                        <LiveDot>This release is live</LiveDot>
                      )}
                    </ReleaseListHeading>
                    <ReleaseListMeta>
                      {release.actorName} ·{' '}
                      {release.pageCount === 1
                        ? '1 page'
                        : `${release.pageCount} pages`}
                    </ReleaseListMeta>
                    <ReleaseListMeta>
                      {new Date(release.createdAt).toLocaleString()}
                    </ReleaseListMeta>
                  </ReleaseListLink>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem
                    className='cursor-pointer'
                    onSelect={() =>
                      void tabs.openTab(
                        `/projects/${projectId}/apps/${partId}/releases?release=${release.id}`,
                      )
                    }
                  >
                    <SquareArrowOutUpRight />
                    Open in new tab
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </ReleaseListItem>
          ))}
        </ReleaseList>
      </nav>
      <ReleasePreview
        key={selected.id}
        projectId={projectId}
        partId={partId}
        release={selected}
        live={selected.id === liveReleaseId}
        published={!!liveReleaseId}
        siteSlug={siteSlug}
        sitesUrl={sitesUrl ?? ''}
        page={page}
      />
    </div>
  );
}
