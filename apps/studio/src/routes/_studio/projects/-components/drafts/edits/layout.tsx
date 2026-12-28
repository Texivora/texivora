import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** The changed pages beside the one being looked at, or above it on phones. */
export function EditsLayout({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 max-md:overflow-y-auto md:grid md:grid-cols-[18rem_minmax(0,1fr)]',
        className,
      )}
      {...props}
    />
  );
}

export function EditsList({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'space-y-3 text-sm max-md:shrink-0 md:min-h-0 md:overflow-y-auto',
        className,
      )}
      {...props}
    />
  );
}

export function EditedPages({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('space-y-2', className)} {...props} />;
}

/** One changed page. The one that shows stands out. */
export function EditedPageItem({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn(
        'space-y-2 rounded-lg border p-3 aria-[current=page]:border-info/60 aria-[current=page]:bg-background',
        className,
      )}
      {...props}
    />
  );
}

export function EditedPageBadge({ isNew }: { isNew: boolean }) {
  return (
    <Badge variant={isNew ? 'success' : 'info'}>
      {isNew ? 'New' : 'Changed'}
    </Badge>
  );
}

/** A page before or after, under the switch between them. */
export function EditedPagePreview({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-col gap-2 max-md:h-[70dvh] max-md:shrink-0',
        className,
      )}
      {...props}
    />
  );
}

export function EditedPageBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    />
  );
}
