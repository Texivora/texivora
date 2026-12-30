import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** What was chosen beside how it looks, or above it in a narrow pane. */
export function ScreenLayout({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className='@container/seo h-full min-h-0 flex-1'>
      <div
        className={cn(
          'h-full min-h-0 @max-3xl/seo:overflow-y-auto @3xl/seo:grid @3xl/seo:grid-cols-[20rem_1fr]',
          className,
        )}
        {...props}
      />
    </div>
  );
}

/** The panel with the fields. Its last part stays in view. */
export function Panel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-col @max-3xl/seo:border-b @3xl/seo:border-r',
        className,
      )}
      {...props}
    />
  );
}

export function PanelFields({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-h-0 flex-1 space-y-5 overflow-y-auto p-4', className)}
      {...props}
    />
  );
}

export function PanelActions({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 border-t px-4 py-2',
        className,
      )}
      {...props}
    />
  );
}

export function Canvas({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      aria-label='Preview'
      className={cn('flex min-h-0 flex-col', className)}
      {...props}
    />
  );
}

export function CanvasBar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-12 items-center gap-2 border-b px-4 py-2',
        className,
      )}
      {...props}
    />
  );
}

export function CanvasContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className='min-h-0 flex-1 bg-muted/40 p-4'>
      <div
        className={cn(
          'h-full overflow-y-auto rounded-lg border bg-card p-6',
          className,
        )}
        {...props}
      />
    </div>
  );
}
