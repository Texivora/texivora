import type { ComponentProps } from 'react';
import { cn } from '../lib/utils';

export function SiteHeader({ className, ...props }: ComponentProps<'header'>) {
  return (
    <header
      data-slot='site-header'
      className={cn(
        'mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6',
        className,
      )}
      {...props}
    />
  );
}

export function SiteHeaderNavigation({
  className,
  ...props
}: ComponentProps<'nav'>) {
  return (
    <nav
      aria-label='Account navigation'
      className={cn('flex items-center gap-2', className)}
      {...props}
    />
  );
}
