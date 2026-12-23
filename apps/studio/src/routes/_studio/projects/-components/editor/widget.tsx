import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  ArrowDown,
  ArrowUp,
  Circle,
  ImageIcon,
  MousePointer2,
  PanelRight,
  Smile,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import type { ComponentProps } from 'react';
import type { SelectionAction } from './canvas/menu';
import { ElementInspector } from './inspector';
import { SelectionInspector } from './selection';

export function InspectorWidget({
  open,
  onOpenChange,
  onExpand,
  selectionCount = 1,
  onAction,
  combinable = false,
  ...props
}: ComponentProps<typeof ElementInspector> & {
  open: boolean;
  /** Whether the selection can become a combined shape. */
  combinable?: boolean;
  selectionCount?: number;
  onAction?: (action: SelectionAction) => void;
  onOpenChange: (open: boolean) => void;
  onExpand: () => void;
}) {
  const Icon =
    props.node.type === 'rectangle'
      ? Square
      : props.node.type === 'circle'
        ? Circle
        : props.node.type === 'text'
          ? Type
          : props.node.type === 'image'
            ? ImageIcon
            : props.node.type === 'icon'
              ? Smile
              : MousePointer2;

  return (
    <aside
      aria-label='Quick inspector'
      // On tablets it sits right under the canvas tools on the right edge.
      className='absolute top-3 right-4 z-30 flex flex-col gap-1 rounded-2xl border bg-card/95 p-1.5 shadow-lg backdrop-blur-sm pane-narrow:top-[calc(50%+10rem)]'
    >
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button
            type='button'
            size='icon-sm'
            variant={open ? 'secondary' : 'ghost'}
            aria-label='Quick properties'
            title='Quick properties'
            className='cursor-pointer rounded-lg'
          >
            <Icon className='size-4' />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side='left'
          align='start'
          sideOffset={12}
          // Keeps it below both Studio header bars and within the window.
          collisionPadding={{ top: 104, bottom: 8 }}
          className='max-h-(--radix-popover-content-available-height) w-68 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto rounded-2xl p-0 shadow-xl'
        >
          <PopoverTitle className='sr-only'>Element properties</PopoverTitle>
          {selectionCount > 1 && onAction ? (
            <SelectionInspector
              count={selectionCount}
              arrangeable={props.arrangeable ?? 0}
              combinable={combinable}
              disabled={props.disabled}
              onAction={onAction}
            >
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label='Expand inspector'
                className='cursor-pointer'
                onClick={onExpand}
              >
                <PanelRight />
              </Button>
            </SelectionInspector>
          ) : (
            <ElementInspector
              {...props}
              onAction={onAction}
              className='border-0'
            >
              <Button
                type='button'
                size='icon-xs'
                variant='ghost'
                aria-label='Expand inspector'
                title='Dock inspector'
                className='cursor-pointer'
                onClick={onExpand}
              >
                <PanelRight />
              </Button>
            </ElementInspector>
          )}
        </PopoverContent>
      </Popover>
      <Button
        type='button'
        size='icon-sm'
        variant='ghost'
        aria-label='Expand inspector'
        title='Expand inspector'
        className='cursor-pointer rounded-lg'
        onClick={onExpand}
      >
        <PanelRight className='size-4' />
      </Button>
      {selectionCount <= 1 && props.node.parentId !== null && (
        <>
          <div className='mx-1 my-1 h-px bg-border' />
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label='Move element up'
            title='Move element up'
            disabled={props.disabled}
            className='cursor-pointer rounded-lg'
            onClick={() => props.onMove(-1)}
          >
            <ArrowUp className='size-4' />
          </Button>
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label='Move element down'
            title='Move element down'
            disabled={props.disabled}
            className='cursor-pointer rounded-lg'
            onClick={() => props.onMove(1)}
          >
            <ArrowDown className='size-4' />
          </Button>
          <Button
            type='button'
            size='icon-sm'
            variant='ghost'
            aria-label='Remove element'
            title='Remove element'
            disabled={props.disabled}
            className='cursor-pointer rounded-lg text-destructive hover:text-destructive'
            onClick={props.onRemove}
          >
            <Trash2 className='size-4' />
          </Button>
        </>
      )}
    </aside>
  );
}
