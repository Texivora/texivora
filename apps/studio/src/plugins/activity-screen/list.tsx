import { Link, useSearch } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { ArrowLeft } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import {
  EditBar,
  EditItem,
  EditPreview,
  EditsLayout,
  EditsList,
} from '../../routes/_studio/projects/-components/drafts/edits/layout';
import {
  DraftArea,
  DraftSite,
} from '../../routes/_studio/projects/-components/drafts/layout';
import { SitePreviewSkeleton } from '../../routes/_studio/projects/-components/site-preview';

/** What scrolls, around the days. */
export function ActivityArea({ className, ...props }: ComponentProps<'div'>) {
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

export function ActivityDays({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('mx-auto w-full max-w-3xl space-y-6 p-4', className)}
      {...props}
    />
  );
}

export function ActivityDayTitle({
  className,
  ...props
}: ComponentProps<'h2'>) {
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

/** An entry. Pressing anywhere on one that opens follows its link. */
export function ActivityRow({
  isOpenable = false,
  className,
  ...props
}: ComponentProps<'li'> & { isOpenable?: boolean }) {
  return (
    <li
      className={cn(
        'relative flex items-start gap-3 rounded-lg px-2 py-2.5',
        isOpenable && 'hover:bg-muted/60',
        className,
      )}
      {...props}
    />
  );
}

/** Around the link of an entry, which covers all of it. */
export function ActivityRowLink({
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant='link'
      className={cn(
        'inline h-auto rounded-lg p-0 text-left font-normal whitespace-normal text-foreground after:absolute after:inset-0 after:rounded-lg hover:no-underline focus-visible:ring-0 focus-visible:after:ring-2 focus-visible:after:ring-ring',
        className,
      )}
      asChild
      {...props}
    />
  );
}

/** What it is about, or the agent that did it. */
export function ActivityRowIcon({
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

export function ActivityRowText({
  className,
  ...props
}: ComponentProps<'div'>) {
  return <div className={cn('min-w-0 flex-1', className)} {...props} />;
}

export function ActivityRowTitle({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm break-words', className)} {...props} />;
}

export function ActivityRowDetail({
  className,
  ...props
}: ComponentProps<'p'>) {
  return (
    <p
      className={cn('text-xs break-words text-muted-foreground', className)}
      {...props}
    />
  );
}

export function ActivityRowTime({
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

/** What an entry is, with the way back to the others. */
export function ActivityEntryBar({ children }: { children?: ReactNode }) {
  return (
    <div className='flex shrink-0 items-center gap-2 border-b px-4 py-2'>
      <Button variant='ghost' size='icon-sm' asChild>
        <Link to='.' search={{}} aria-label='Back to Activity'>
          <ArrowLeft />
        </Link>
      </Button>
      <div className='min-w-0 flex-1'>{children}</div>
    </div>
  );
}

/** An entry while it loads. */
export function ActivityEntrySkeleton() {
  return (
    <>
      <ActivityEntryBar>
        <div className='flex h-5 items-center'>
          <Skeleton className='h-3.5 w-48 max-w-full' />
        </div>
        <div className='flex h-4 items-center'>
          <Skeleton className='h-3 w-36 max-w-full' />
        </div>
      </ActivityEntryBar>
      <DraftArea role='status' aria-label='Loading the changes'>
        <EditsLayout>
          <EditsList>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-12' />
            </div>
            <ul>
              <EditItem>
                <EditBar>
                  <Skeleton className='h-4 w-24' />
                  <Skeleton className='h-5 w-16 rounded-full' />
                </EditBar>
                <Skeleton className='h-4 w-48' />
              </EditItem>
            </ul>
          </EditsList>
          <EditPreview>
            <EditBar className='h-8'>
              <Skeleton className='h-4 w-24' />
            </EditBar>
            <DraftSite>
              <SitePreviewSkeleton />
            </DraftSite>
          </EditPreview>
        </EditsLayout>
      </DraftArea>
    </>
  );
}

/** The screen until it is there: the list, or the entry of the address. */
export function ActivityLoading() {
  const { entry } = useSearch({ strict: false });

  return entry ? <ActivityEntrySkeleton /> : <ActivitySkeleton />;
}

// More than most screens show; the area clips the rest.
const rows = Array.from({ length: 24 }, (_, row) => `row-${row}`);

/** Entries that are not there yet. */
export function ActivityRowsSkeleton({ count }: { count: number }) {
  return (
    <ul aria-hidden='true'>
      {rows.slice(0, count).map((row) => (
        <ActivityRow key={row}>
          <Skeleton className='size-8 shrink-0 rounded-full' />
          <ActivityRowText>
            <div className='flex h-5 items-center'>
              <Skeleton className='h-3.5 w-48 max-w-full' />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-28 max-w-full' />
            </div>
          </ActivityRowText>
          <div className='flex h-5 items-center'>
            <Skeleton className='h-3 w-12' />
          </div>
        </ActivityRow>
      ))}
    </ul>
  );
}

/** The whole screen while it loads. */
export function ActivitySkeleton() {
  return (
    <ActivityArea className='overflow-hidden'>
      <ActivityDays>
        <section>
          <ActivityDayTitle aria-hidden='true'>
            <Skeleton className='h-3 w-14' />
          </ActivityDayTitle>
          <ActivityRowsSkeleton count={rows.length} />
        </section>
      </ActivityDays>
    </ActivityArea>
  );
}
