import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import { cn } from '@texivora/ui/lib/utils';
import { X } from 'lucide-react';
import { assetUrl } from '../../-utils/asset-files';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A chosen image, small. Resting on it shows it larger, and its corner has the
 * button that removes it when it can go.
 */
export function AssetThumbnail({
  assetId,
  label,
  className,
  onRemove,
}: {
  assetId: string;
  /** What the image is for, for the name of the button. */
  label: string;
  className?: string;
  onRemove?: (() => void) | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const source = assetUrl(projectId, assetId);

  return (
    <span className='group/thumbnail relative inline-flex shrink-0'>
      <HoverCard openDelay={500} closeDelay={50}>
        <HoverCardTrigger asChild>
          <img
            src={source}
            alt=''
            className={cn('size-8 rounded border object-cover', className)}
          />
        </HoverCardTrigger>
        <HoverCardContent side='left' className='w-auto p-1.5'>
          <img
            src={source}
            alt=''
            className='max-h-56 max-w-64 rounded object-contain'
          />
        </HoverCardContent>
      </HoverCard>
      {onRemove && (
        <Button
          type='button'
          size='icon-xs'
          variant='outline'
          aria-label={`Remove ${label}`}
          className='absolute -top-1.5 -right-1.5 size-4 rounded-full bg-background p-0 opacity-0 shadow-sm focus-visible:opacity-100 group-hover/thumbnail:opacity-100 dark:bg-background [@media(hover:none)]:opacity-100 [&_svg]:size-2.5!'
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
    </span>
  );
}
