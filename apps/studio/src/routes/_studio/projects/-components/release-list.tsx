import { createLink } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A project's releases, newest first. */
export function ReleaseList({
  'aria-label': label = 'Releases',
  className,
  ...props
}: ComponentProps<'ol'>) {
  return (
    <ol aria-label={label} className={cn('space-y-1', className)} {...props} />
  );
}

export function ReleaseListItem(props: ComponentProps<'li'>) {
  return <li {...props} />;
}

/** A release's row; aria-current marks the one being previewed. */
function ReleaseListAnchor({ className, ...props }: ComponentProps<'a'>) {
  return (
    <a
      className={cn(
        'flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-3 py-2 text-left text-sm hover:bg-accent aria-[current=true]:bg-accent',
        className,
      )}
      {...props}
    />
  );
}

/** A router link styled as a release's row. */
export const ReleaseListLink = createLink(ReleaseListAnchor);

export function ReleaseListHeading({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    />
  );
}

export function ReleaseListTitle({
  className,
  ...props
}: ComponentProps<'span'>) {
  return <span className={cn('font-medium', className)} {...props} />;
}

export function ReleaseListMeta({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('truncate text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}
