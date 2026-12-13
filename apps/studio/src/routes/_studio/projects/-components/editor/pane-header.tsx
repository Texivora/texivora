import { SelectTrigger } from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** The bar above a split-view pane: its page choice and pane actions. */
export function PaneHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex h-12 shrink-0 items-center gap-1 border-b px-2',
        className,
      )}
      {...props}
    />
  );
}

export function PaneSelectTrigger({
  className,
  ...props
}: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      className={cn(
        'h-7 min-w-0 flex-1 border-0 text-xs shadow-none',
        className,
      )}
      {...props}
    />
  );
}
