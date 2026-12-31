import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Globe } from 'lucide-react';
import { releasesQueryOptions } from '../../-utils/releases';
import { AutoPublishIndicator } from './auto-publish-indicator';
import { PublishPanel } from './publish-panel';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * The header's Publish button, which shows when each save publishes the live
 * site, and what it opens. The URL has whether it is open.
 */
export function PublishPopover({
  projectName,
  partId,
  open,
}: {
  projectName: string;
  partId: string;
  open: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const releases = useQuery(releasesQueryOptions(projectId, partId));
  const auto = !!releases.data?.liveReleaseId && releases.data.autoPublish;

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        void navigate({
          to: '.',
          resetScroll: false,
          search: (previous) => ({
            ...previous,
            panel: next ? 'publish' : undefined,
            detail: undefined,
          }),
        });
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size='sm'
          variant='outline'
          aria-label={auto ? 'Publish (auto publish is on)' : 'Publish'}
          // The auto publish icon has its own tooltip.
          {...(auto ? {} : { title: 'Publish' })}
          className='cursor-pointer'
        >
          <Globe className='size-4' />
          {/* Smaller headers keep only the icon. */}
          <span className='hidden @3xl/studio-header:inline'>Publish</span>
          {auto && <AutoPublishIndicator />}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        sideOffset={8}
        className='w-96 max-w-(--radix-popover-content-available-width)'
      >
        <PopoverTitle className='sr-only'>Publish</PopoverTitle>
        <PublishPanel projectName={projectName} partId={partId} />
      </PopoverContent>
    </Popover>
  );
}
