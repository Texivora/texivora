import { Button } from '@texivora/ui/components/button';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { useQueryDock, useQueryDockTabbed } from '../../-hooks/query-dock';

export function QueryDockActions() {
  const dock = useQueryDock();
  const tabbed = useQueryDockTabbed();

  return (
    <div
      className='flex shrink-0 items-center gap-1 border-l pl-2'
      aria-label='Query panel actions'
    >
      {!tabbed && (
        <Button
          type='button'
          size='icon-xs'
          variant='ghost'
          aria-label={dock.full ? 'Restore query dock' : 'Maximize query dock'}
          title={dock.full ? 'Restore query dock' : 'Maximize query dock'}
          onClick={dock.maximize}
        >
          {dock.full ? <Minimize2 /> : <Maximize2 />}
        </Button>
      )}
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label='Close query dock'
        title='Close query dock'
        onClick={dock.close}
      >
        <X />
      </Button>
    </div>
  );
}
