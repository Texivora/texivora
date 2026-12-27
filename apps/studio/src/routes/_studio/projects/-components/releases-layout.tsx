import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** An app's releases beside a preview of one, or above it in narrow panes. */
export function ReleasesLayout({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid h-full min-h-0 flex-1 grid-rows-[auto_1fr] @xl/pane:grid-cols-[16rem_1fr] @xl/pane:grid-rows-1',
        className,
      )}
      {...props}
    />
  );
}

export function ReleaseHistory({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav
      className={cn(
        'min-h-0 overflow-y-auto border-b p-2 [scrollbar-gutter:stable] @max-xl/pane:max-h-48 @xl/pane:border-r @xl/pane:border-b-0',
        className,
      )}
      {...props}
    />
  );
}

export function ReleaseHistoryHeading({
  className,
  ...props
}: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn(
        'flex items-baseline justify-between px-3 py-2 text-sm font-semibold',
        className,
      )}
      {...props}
    />
  );
}

/** One release: a bar above the site as it was published. */
export function ReleaseDetail({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <section
      className={cn('flex h-full min-h-0 flex-col', className)}
      {...props}
    />
  );
}

export function ReleaseDetailBar({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2 border-b px-4 py-2',
        className,
      )}
      {...props}
    />
  );
}

export function ReleaseDetailActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('ml-auto flex items-center gap-2', className)}
      {...props}
    />
  );
}

export function ReleaseDetailSite({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-h-0 flex-1 bg-muted/40 p-4', className)}
      {...props}
    />
  );
}
