import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Settings of a site, in a column in the middle of its screen. */
export function SiteSection({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <div className='min-h-0 flex-1 overflow-y-auto p-6 [scrollbar-gutter:stable]'>
      <section
        className={cn('mx-auto max-w-2xl space-y-4 text-sm', className)}
        {...props}
      />
    </div>
  );
}

/** What a site has of something, such as its domains. */
export function SiteSectionList({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn('divide-y rounded-md border px-3', className)}
      {...props}
    />
  );
}
