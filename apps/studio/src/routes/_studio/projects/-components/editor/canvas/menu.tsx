import { shapeOperation } from '@texivora/kernel';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@texivora/ui/components/context-menu';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Group,
  MousePointer2,
  Trash2,
  Ungroup,
  X,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import type { ArrangeAction } from '../../../-utils/alignment';
import { type ShapeAction, shapeLabels } from '../../../-utils/shapes';
import { shapeIcons } from '../node-icons';
import { Shortcut } from '../shortcut';

export type SelectionAction =
  | ArrangeAction
  | ShapeAction
  | 'duplicate'
  | 'delete'
  | 'front'
  | 'back'
  | 'group'
  | 'ungroup'
  | 'all'
  | 'clear';

export function CanvasMenu({
  'aria-label': label = 'Canvas actions',
  count,
  combinable,
  disabled,
  onAction,
  ...props
}: ComponentProps<typeof ContextMenuContent> & {
  count: number;
  /** Whether the selection can become a combined shape. */
  combinable: boolean;
  disabled: boolean;
  onAction: (action: SelectionAction) => void;
}) {
  return (
    <ContextMenuContent aria-label={label} {...props}>
      <ContextMenuItem
        disabled={disabled || count < 2}
        onSelect={() => onAction('group')}
      >
        <Group />
        Group selection
        <Shortcut className='ml-auto pl-4' hotkey='Mod+G' />
      </ContextMenuItem>
      <ContextMenuItem
        disabled={disabled || !count}
        onSelect={() => onAction('ungroup')}
      >
        <Ungroup />
        Ungroup selection
        <Shortcut className='ml-auto pl-4' hotkey='Mod+Shift+G' />
      </ContextMenuItem>
      <ContextMenuSeparator />
      {shapeOperation.options.map((operation) => {
        const Icon = shapeIcons[operation];

        return (
          <ContextMenuItem
            key={operation}
            disabled={disabled || !combinable}
            onSelect={() => onAction(`shape-${operation}`)}
          >
            <Icon className='size-4' />
            {shapeLabels[operation]} selection
          </ContextMenuItem>
        );
      })}
      <ContextMenuSeparator />
      <ContextMenuItem
        disabled={disabled || !count}
        onSelect={() => onAction('duplicate')}
      >
        <Copy className='size-4' />
        Duplicate selection
        <Shortcut className='ml-auto pl-4' hotkey='Mod+D' />
      </ContextMenuItem>
      <ContextMenuItem
        disabled={disabled || !count}
        onSelect={() => onAction('front')}
      >
        <ArrowUpToLine className='size-4' />
        Bring to front
      </ContextMenuItem>
      <ContextMenuItem
        disabled={disabled || !count}
        onSelect={() => onAction('back')}
      >
        <ArrowDownToLine className='size-4' />
        Send to back
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem disabled={disabled} onSelect={() => onAction('all')}>
        <MousePointer2 className='size-4' />
        Select all
        <Shortcut className='ml-auto pl-4' hotkey='Mod+A' />
      </ContextMenuItem>
      <ContextMenuItem onSelect={() => onAction('clear')}>
        <X className='size-4' />
        Deselect
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        disabled={disabled || !count}
        className='text-destructive focus:text-destructive'
        onSelect={() => onAction('delete')}
      >
        <Trash2 className='size-4' />
        Delete selection
        <Shortcut className='ml-auto pl-4' hotkey='Delete' />
      </ContextMenuItem>
    </ContextMenuContent>
  );
}
