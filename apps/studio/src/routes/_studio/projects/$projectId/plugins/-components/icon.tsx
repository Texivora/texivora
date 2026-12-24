import { cn } from '@texivora/ui/lib/utils';
import type { ProjectPlugin } from '../../../-utils/plugins';

/** The plugin's own icon, on white because its colors are made for that. */
export function PluginIcon({
  plugin: { iconUrl },
  className,
}: {
  plugin: ProjectPlugin;
  className?: string;
}) {
  if (!iconUrl) {
    return null;
  }

  return (
    <img
      src={iconUrl}
      alt=''
      className={cn(
        'size-8 shrink-0 rounded-md border bg-white object-contain p-1.5',
        className,
      )}
    />
  );
}
