import { SidebarContent, SidebarHeader } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import { Layers } from 'lucide-react';
import type { ComponentProps } from 'react';
import { AlignmentBar } from './alignment';
import type { SelectionAction } from './canvas/menu';
import { ShapeBar } from './shape-bar';
import { ToolButton } from './tool-button';

export function SelectionInspector({
  'aria-label': label = 'Element inspector',
  className,
  count,
  arrangeable,
  combinable = false,
  disabled,
  onAction,
  children,
  ...props
}: ComponentProps<'aside'> & {
  count: number;
  /** How many selected elements alignment can move. */
  arrangeable: number;
  /** Whether the selection can become a combined shape. */
  combinable?: boolean;
  disabled: boolean;
  onAction: (action: SelectionAction) => void;
}) {
  return (
    <aside
      aria-label={label}
      className={cn('flex h-full min-h-0 flex-col border-l bg-card', className)}
      {...props}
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
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled || count < 2}
          onClick={() => onAction('group')}
        >
          Group selection
        </ToolButton>
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled}
          onClick={() => onAction('ungroup')}
        >
          Ungroup selection
        </ToolButton>
        <p className='text-muted-foreground'>
          Shift-click to change the selection; double-click a group to step into
          it. Drag a selected element to move the selection together.
        </p>
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled}
          onClick={() => onAction('duplicate')}
        >
          Duplicate selection
        </ToolButton>
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled}
          onClick={() => onAction('front')}
        >
          Bring to front
        </ToolButton>
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled}
          onClick={() => onAction('back')}
        >
          Send to back
        </ToolButton>
        <ToolButton
          variant='outline'
          size='sm'
          disabled={disabled}
          className='text-destructive'
          onClick={() => onAction('delete')}
        >
          Delete selection
        </ToolButton>
      </SidebarContent>
    </aside>
  );
}
