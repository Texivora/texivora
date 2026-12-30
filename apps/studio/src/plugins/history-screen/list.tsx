import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** What scrolls, around the days. */
export function HistoryArea({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]',
        className,
      )}
      {...props}
    />
  );
}

export function HistoryDays({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('mx-auto w-full max-w-3xl space-y-6 p-4', className)}
      {...props}
    />
  );
}

export function HistoryDayTitle({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn(
        'mb-1 flex h-6 items-center px-2 text-xs font-medium text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function HistoryRow({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn('flex items-start gap-3 px-2 py-2.5', className)}
      {...props}
    />
  );
}

/** What it is about, or the agent that did it. */
export function HistoryRowIcon({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  );
}

export function HistoryRowText({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('min-w-0 flex-1', className)} {...props} />;
}

export function HistoryRowTitle({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm break-words', className)} {...props} />;
}

export function HistoryRowDetail({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn('text-xs break-words text-muted-foreground', className)}
      {...props}
    />
  );
}

export function HistoryRowTime({
  className,
  ...props
}: ComponentProps<'time'>) {
  return (
    <time
      className={cn(
        'shrink-0 text-xs leading-5 text-muted-foreground tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

// More than most screens show; the area clips the rest.
const rows = Array.from({ length: 24 }, (_, row) => `row-${row}`);

/** Entries that are not there yet. */
export function HistoryRowsSkeleton({ count }: { count: number }) {
  return (
    <ul aria-hidden='true'>
      {rows.slice(0, count).map((row) => (
        <HistoryRow key={row}>
          <Skeleton className='size-8 shrink-0 rounded-full' />
          <HistoryRowText>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-3.5 w-48 max-w-full' />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-28 max-w-full' />
            </div>
          </HistoryRowText>
          <div className='flex h-5 items-center'>
            <Skeleton className='h-3 w-12' />
          </div>
        </HistoryRow>
      ))}
    </ul>
  );
}

/** The whole screen while it loads. */
export function HistorySkeleton() {
  return (
    <HistoryArea className='overflow-hidden'>
      <HistoryDays>
        <section>
          <HistoryDayTitle aria-hidden='true'>
            <Skeleton className='h-3 w-14' />
          </HistoryDayTitle>
          <HistoryRowsSkeleton count={rows.length} />
        </section>
      </HistoryDays>
    </HistoryArea>
  );
}
