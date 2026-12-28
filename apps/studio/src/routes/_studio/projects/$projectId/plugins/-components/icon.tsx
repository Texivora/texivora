import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@texivora/ui/components/avatar';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { monogram } from '../../../../-utils/monogram';
import { PackIcon } from '../../../-components/icons/drawing';
import { makerPicture, type ProjectPlugin } from '../../../-utils/plugins';

/**
 * The plugin's own icon, or the picture of who makes it. Without either, the
 * first icon it brings, and else its initials.
 */
export function PluginIcon({
  plugin,
  className,
}: {
  plugin: ProjectPlugin;
  className?: string;
}) {
  const { name, iconUrl, drawings } = plugin;
  const picture = iconUrl ?? makerPicture(plugin);
  const [drawing] = Object.values(drawings);

  return (
    <Avatar
      aria-hidden='true'
      className={cn('rounded-md border text-xs', className)}
    >
      {picture && (
        <>
          <Skeleton className='absolute inset-0 rounded-none' />
          <AvatarImage
            src={picture}
            alt=''
            referrerPolicy='no-referrer'
            className={cn(
              // On white, because its colors are made for that.
              'relative bg-white object-contain',
              iconUrl && 'p-[18%]',
            )}
          />
        </>
      )}
      <AvatarFallback
        // Time for the picture to load, so this does not flash before it.
        delayMs={picture ? 500 : undefined}
        className='relative rounded-[inherit] bg-accent text-[length:inherit] font-semibold text-accent-foreground'
      >
        {drawing ? (
          <PackIcon icon={drawing} className='size-3/5' />
        ) : (
          monogram(name)
        )}
      </AvatarFallback>
    </Avatar>
  );
}
