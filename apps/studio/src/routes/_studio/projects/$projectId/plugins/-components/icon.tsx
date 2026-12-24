import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@texivora/ui/components/avatar';
import { cn } from '@texivora/ui/lib/utils';
import { monogram } from '../../../../-utils/monogram';
import type { ProjectPlugin } from '../../../-utils/plugins';

/** The plugin's own icon, or its initials when it has none or none loads. */
export function PluginIcon({
  plugin: { name, iconUrl },
  className,
}: {
  plugin: ProjectPlugin;
  className?: string;
}) {
  return (
    <Avatar
      aria-hidden='true'
      className={cn('rounded-md border text-xs', className)}
    >
      {iconUrl && (
        // On white, because its colors are made for that.
        <AvatarImage
          src={iconUrl}
          alt=''
          className='bg-white object-contain p-[18%]'
        />
      )}
      <AvatarFallback
        // Time for the icon to load, so the initials do not flash before it.
        delayMs={iconUrl ? 500 : undefined}
        className='rounded-[inherit] bg-accent text-[length:inherit] font-semibold text-accent-foreground'
      >
        {monogram(name)}
      </AvatarFallback>
    </Avatar>
  );
}
