import { Button } from '@texivora/ui/components/button';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useQueryDock, useQueryDockTabbed } from '../../-hooks/query-dock';

export function QueryDockActions() {
  const dock = useQueryDock();
  const tabbed = useQueryDockTabbed();
  const name = dock.value ? 'panel' : 'query dock';
  const resizing = `${dock.full ? 'Restore' : 'Maximize'} ${name}`;

  return (
    <div
      className='flex shrink-0 items-center gap-1 border-l pl-2'
      aria-label='Panel actions'
    >
      {!tabbed && (
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label={resizing}
          title={resizing}
          onClick={dock.maximize}
        >
          {dock.full ? <Minimize2 /> : <Maximize2 />}
        </Button>
      )}
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Close ${name}`}
        title={`Close ${name}`}
        onClick={dock.close}
      >
        <X />
      </Button>
    </div>
  );
}
