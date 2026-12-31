import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Download, ExternalLink } from 'lucide-react';
import { ProjectPaneSkeleton } from './pane-skeleton';
import {
  ReleaseDetail,
  ReleaseDetailActions,
  ReleaseDetailBar,
  ReleaseDetailSite,
  ReleaseHistory,
  ReleaseHistoryHeading,
  ReleasesLayout,
} from './releases-layout';
import { SitePreviewSkeleton } from './site-preview';

// More than most screens show; the list clips the rest.
const releases = Array.from({ length: 16 }, (_, item) => `release-${item}`);

/** The row of a release while it loads. */
export function ReleaseRowSkeleton() {
  return (
    <li className='flex flex-col gap-0.5 px-3 py-2'>
      <div className='flex h-5 items-center'>
        <Skeleton className='h-3.5 w-20' />
      </div>
      <div className='flex h-4 items-center'>
        <Skeleton className='h-3 w-32' />
      </div>
      <div className='flex h-4 items-center'>
        <Skeleton className='h-3 w-36' />
      </div>
    </li>
  );
}

/** An app's releases, and the preview of one, while they load. */
export function ReleasesViewSkeleton() {
  return (
    <ReleasesLayout>
      <ReleaseHistory aria-hidden='true' className='overflow-y-hidden'>
        <ReleaseHistoryHeading>
          History
          <Skeleton className='h-3 w-4' />
        </ReleaseHistoryHeading>
        <ol className='space-y-1'>
          {releases.map((release) => (
            <ReleaseRowSkeleton key={release} />
          ))}
        </ol>
      </ReleaseHistory>
      <ReleaseDetail>
        <ReleaseDetailBar>
          <Skeleton className='h-3.5 w-20' />
          <ReleaseDetailActions>
            <Skeleton className='h-8 w-40' />
            <div className='flex shrink-0 items-center gap-0.5'>
              <Button
                disabled
                variant='ghost'
                size='icon-sm'
                aria-label='Open the release'
              >
                <ExternalLink />
              </Button>
              <Button
                disabled
                variant='ghost'
                size='icon-sm'
                aria-label='Download the release'
              >
                <Download />
              </Button>
            </div>
          </ReleaseDetailActions>
        </ReleaseDetailBar>
        <ReleaseDetailSite>
          <SitePreviewSkeleton />
        </ReleaseDetailSite>
      </ReleaseDetail>
    </ReleasesLayout>
  );
}

/** The whole Releases screen while it loads. */
export function ReleasesSkeleton() {
  return (
    <ProjectPaneSkeleton label='releases'>
      <ReleasesViewSkeleton />
    </ProjectPaneSkeleton>
  );
}
