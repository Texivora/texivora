import { Button } from '@texivora/ui/components/button';
import { Label } from '@texivora/ui/components/label';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@texivora/ui/components/resizable';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Switch } from '@texivora/ui/components/switch';
import { Eraser } from 'lucide-react';
import { useQueryView } from '../../-hooks/query-view';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../collection-frame';
import { QueryDockActions } from './dock-actions';
import { ResultsBar } from './query-results';
import { QueryTabs } from './query-view';

const rows = Array.from({ length: 24 }, (_, row) => `row-${row}`);

/** A variable's query while it loads: the flow beside the rows it returns. */
export function VariableQuerySkeleton() {
  const { apply } = useQueryView();

  return (
    <CollectionView
      role='status'
      aria-label='Loading the query'
      className='min-h-0 flex-1'
    >
      <CollectionHeader>
        <CollectionTitle>
          <Skeleton className='h-4 w-28' />
        </CollectionTitle>
        <CollectionAddress>Variable</CollectionAddress>
        <CollectionActions>
          <QueryTabs />
          <div className='flex items-center gap-2'>
            <Switch
              id='loading-live-edits'
              disabled
              checked={apply !== 'manual'}
            />
            <Label htmlFor='loading-live-edits'>Apply live edits</Label>
          </div>
          {apply === 'manual' && (
            <Button size='sm' disabled>
              Apply
            </Button>
          )}
          <Button size='sm' variant='outline' disabled>
            <Eraser />
            Clear query
          </Button>
          <Button size='sm' variant='ghost' disabled>
            Discard
          </Button>
          <Button size='sm' disabled>
            Save
          </Button>
          <QueryDockActions />
        </CollectionActions>
      </CollectionHeader>
      <ResizablePanelGroup orientation='horizontal' className='min-h-0 flex-1'>
        <ResizablePanel id='query-editor' defaultSize='60' minSize='20'>
          <div className='flex h-full flex-col items-center justify-center gap-20 overflow-hidden'>
            <Skeleton className='h-21 w-64 shrink-0 rounded-lg' />
            <Skeleton className='h-14 w-64 shrink-0 rounded-lg' />
          </div>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id='query-results' defaultSize='40' minSize='15'>
          <div className='flex h-full min-h-0 flex-col overflow-hidden'>
            <ResultsBar>
              <h3 className='font-medium'>Results</h3>
              <Skeleton className='h-3.5 w-12' />
            </ResultsBar>
            <div className='min-h-0 flex-1 overflow-hidden'>
              {rows.map((row) => (
                <div
                  key={row}
                  className='flex h-9 items-center gap-6 border-b px-4'
                >
                  <Skeleton className='h-3.5 w-32' />
                  <Skeleton className='h-3.5 w-24' />
                  <Skeleton className='h-3.5 w-16' />
                </div>
              ))}
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </CollectionView>
  );
}
