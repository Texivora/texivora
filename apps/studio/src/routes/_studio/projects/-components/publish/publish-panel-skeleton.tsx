import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { AutoPublishField } from './auto-publish-field';
import { SiteLinks } from './site-links';

/** Publishing a site that is live, which most are, while it loads. */
export function PublishPanelSkeleton({ partId }: { partId: string }) {
  return (
    <div
      role='status'
      aria-label='Loading publishing'
      className='min-w-0 space-y-4'
    >
      <div className='flex h-5.5 items-center justify-between gap-2'>
        <Skeleton className='h-3.5 w-40' />
        <Skeleton className='h-5.5 w-11 rounded-full' />
      </div>
      <div className='flex h-4 items-center'>
        <Skeleton className='h-3 w-52' />
      </div>
      <Button size='sm' disabled className='w-full'>
        Publish changes
      </Button>
      <AutoPublishField disabled checked={false} />
      <SiteLinks partId={partId} releases={undefined} domains={undefined} />
    </div>
  );
}
