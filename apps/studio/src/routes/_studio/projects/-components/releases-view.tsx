import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Columns2, History, SquareArrowOutUpRight } from 'lucide-react';
import { NewTabLink } from '../../-components/tabs/new-tab-link';
import { allReleases, releasesQueryOptions } from '../-utils/releases';
import { PaneEmpty } from '../$projectId/-layout';
import { LiveDot } from './live-dot';
import {
  ReleaseList,
  ReleaseListHeading,
  ReleaseListItem,
  ReleaseListLink,
  ReleaseListMeta,
  ReleaseListTitle,
} from './release-list';
import { ReleasePreview } from './release-preview';
import { SplitLink } from './split/split-link';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** An app's releases, with one shown in a preview. */
export function ReleasesView({
  partId,
  releaseId,
  page,
}: {
  partId: string;
  /** The release to show; the live or latest one when absent. */
  releaseId?: string | undefined;
  /** The release page to preview. */
  page?: string | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const releases = useSuspenseQuery(
    releasesQueryOptions(projectId, partId, allReleases),
  );
  const { liveReleaseId, siteSlug, sitesUrl, total } = releases.data;
  const selected =
    releases.data.releases.find((release) => release.id === releaseId) ??
    releases.data.live ??
    releases.data.releases[0];

  if (!selected) {
    return (
      <PaneEmpty
        icon={<History />}
        title='No releases yet'
        description='Each time this app is published, the release is kept here so you can look back at it or make it live again.'
      >
        <Button size='sm' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, panel: 'publish' })}
          >
            Publish
          </Link>
        </Button>
      </PaneEmpty>
    );
  }

  return (
    <div className='grid h-full min-h-0 flex-1 grid-rows-[auto_1fr] @xl/pane:grid-cols-[16rem_1fr] @xl/pane:grid-rows-1'>
      <nav
        aria-labelledby='release-history-heading'
        className='min-h-0 overflow-y-auto border-b p-2 @max-xl/pane:max-h-48 @xl/pane:border-r @xl/pane:border-b-0'
      >
        <h2
          id='release-history-heading'
          className='flex items-baseline justify-between px-3 py-2 text-sm font-semibold'
        >
          History
          <span className='text-xs font-normal text-muted-foreground'>
            {total}
          </span>
        </h2>
        <ReleaseList>
          {releases.data.releases.map((release) => (
            <ReleaseListItem key={release.id}>
              <ContextMenu>
                <ContextMenuTrigger asChild>
                  <ReleaseListLink
                    to='/projects/$projectId/apps/$partId/releases'
                    params={{ projectId, partId }}
                    search={{ release: release.id }}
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
                  <ContextMenuItem asChild className='cursor-pointer'>
                    <NewTabLink
                      href={`/projects/${projectId}/apps/${partId}/releases?release=${release.id}`}
                    >
                      <SquareArrowOutUpRight />
                      Open in new tab
                    </NewTabLink>
                  </ContextMenuItem>
                  <ContextMenuItem asChild className='cursor-pointer'>
                    <SplitLink
                      projectId={projectId}
                      pane={{
                        kind: 'release',
                        part: partId,
                        release: release.id,
                      }}
                    >
                      <Columns2 />
                      Open in split view
                    </SplitLink>
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </ReleaseListItem>
          ))}
        </ReleaseList>
      </nav>
      <ReleasePreview
        key={selected.id}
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
