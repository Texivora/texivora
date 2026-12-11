import { Button } from '@texivora/ui/components/button';
import { SidebarContent, SidebarHeader } from '@texivora/ui/components/sidebar';
import { Layers } from 'lucide-react';
import type { ReactNode } from 'react';
import { AlignmentBar } from './alignment';
import type { SelectionAction } from './canvas/menu';
import { ShapeBar } from './shape-bar';

export function SelectionInspector({
  count,
  arrangeable,
  combinable = false,
  disabled,
  onAction,
  children,
}: {
  count: number;
  /** How many selected elements alignment can move. */
  arrangeable: number;
  /** Whether the selection can become a combined shape. */
  combinable?: boolean;
  disabled: boolean;
  onAction: (action: SelectionAction) => void;
  children?: ReactNode;
}) {
  return (
    <aside
      aria-label='Element inspector'
      className='flex h-full min-h-0 flex-col border-l bg-card'
    >
      <SidebarHeader className='h-12 flex-row items-center border-b px-4'>
        <Layers className='size-4' />
        <h2 className='mr-auto text-xs font-semibold'>
          {count} elements selected
        </h2>
        {children}
      </SidebarHeader>
      <SidebarContent className='gap-3 p-4 text-xs'>
        <AlignmentBar
          count={arrangeable}
          disabled={disabled}
          onAction={onAction}
        />
        <ShapeBar disabled={disabled || !combinable} onAction={onAction} />
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled || count < 2}
          onClick={() => onAction('group')}
        >
          Group selection
        </Button>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          onClick={() => onAction('ungroup')}
        >
          Ungroup selection
        </Button>
        <p className='text-muted-foreground'>
          Shift-click to change the selection; double-click a group to step into
          it. Drag a selected element to move the selection together.
        </p>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          className='cursor-pointer'
          onClick={() => onAction('duplicate')}
        >
          Duplicate selection
        </Button>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          className='cursor-pointer'
          onClick={() => onAction('front')}
        >
          Bring to front
        </Button>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          className='cursor-pointer'
          onClick={() => onAction('back')}
        >
          Send to back
        </Button>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={disabled}
          className='cursor-pointer text-destructive'
          onClick={() => onAction('delete')}
        >
          Delete selection
        </Button>
      </SidebarContent>
    </aside>
  );
}
