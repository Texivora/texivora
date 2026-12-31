import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** One part of the story: its text, and a picture where none stays in view. */
export function Chapter({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      className={cn(
        'grid items-center gap-8 px-6 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:px-10 follows:grid-cols-[minmax(0,1fr)] follows:py-0',
        className,
      )}
      {...props}
    />
  );
}

export function ChapterText({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('min-w-0', className)} {...props} />;
}

export function ChapterPicture({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'h-[34rem] min-w-0 rounded-3xl bg-primary p-3 sm:p-6 follows:hidden',
        className,
      )}
      {...props}
    />
  );
}
