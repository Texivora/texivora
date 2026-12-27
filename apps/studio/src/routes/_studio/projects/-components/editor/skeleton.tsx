import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { useFillsHeader } from '../../../-components/shell/header-slot';
import { ScreenHeaderLoading } from '../header-loading';

const inspectorRows = ['w-24', 'w-full', 'w-full', 'w-20', 'w-full', 'w-3/4'];

/** The editor's shape while its page loads: the canvas beside the inspector. */
export function EditorSkeleton() {
  useFillsHeader();

  return (
    <div
      role='status'
      aria-label='Loading page'
      className='grid h-full min-h-0 overflow-hidden pane-wide:grid-cols-[minmax(0,1fr)_17rem]'
    >
      <ScreenHeaderLoading />
      <div className='flex min-h-0 items-center justify-center overflow-hidden p-8'>
        <div className='aspect-[7/5] w-full border bg-card' />
      </div>
      <div className='hidden flex-col gap-4 border-l bg-card p-4 pane-wide:flex'>
        {inspectorRows.map((width, row) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the rows never change.
          <Skeleton key={row} className={cn('h-6 bg-muted', width)} />
        ))}
      </div>
    </div>
  );
}
