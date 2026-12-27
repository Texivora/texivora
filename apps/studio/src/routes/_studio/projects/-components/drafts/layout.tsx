import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Around the app of a draft, and what went wrong with it. */
export function DraftArea({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-3 bg-muted/40 p-4',
        className,
      )}
      {...props}
    />
  );
}

export function DraftSite({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('min-h-0 flex-1', className)} {...props} />;
}
