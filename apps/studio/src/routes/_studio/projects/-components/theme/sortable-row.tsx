import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { flushSync } from 'react-dom';
import { useProjectPermission } from '../../-hooks/project-access';
import { type ThemeFormApi, useThemeFormContext } from './editor';
import { TokenAction, TokenActions, TokenRow } from './token-section';

type DraggedToken = { index: number; form: ThemeFormApi };

/**
 * A token that moves by dragging its handle onto another one of its list, with
 * the arrow keys while the handle has focus, or from the menu a click opens.
 */
export function SortableTokenRow({
  list,
  label,
  index,
  count,
  onMove,
  onRemove,
  children,
}: {
  list: 'colors' | 'spacing' | 'radii' | 'textStyles';
  label: string;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  children: ReactNode;
}) {
  const { form, saving } = useThemeFormContext();
  const canDesign = useProjectPermission('design');
  const enabled = canDesign && !saving;
  const [open, setOpen] = useState(false);
  const handle = useRef<HTMLSpanElement>(null);
  const type = `theme-${list}`;
  const [{ dragging }, drag, preview] = useDrag(
    () => ({
      type,
      item: { index, form },
      canDrag: enabled,
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [type, index, form, enabled],
  );
  const [{ from }, drop] = useDrop(
    () => ({
      accept: type,
      // Another pane can show another theme.
      canDrop: (item: DraggedToken) =>
        item.form === form && item.index !== index,
      drop: (item: DraggedToken) => onMove(item.index, index),
      collect: (monitor) => ({
        from:
          monitor.isOver() && monitor.canDrop()
            ? monitor.getItem<DraggedToken>().index
            : undefined,
      }),
    }),
    [type, index, form, onMove],
  );

  function moveTo(to: number) {
    if (enabled && to >= 0 && to < count) {
      // Moving the row takes focus from its handle.
      flushSync(() => onMove(index, to));
      handle.current?.focus();
    }
  }

  return (
    <TokenRow
      ref={(element) => {
        preview(drop(element));
      }}
      className={cn(
        dragging && 'opacity-40',
        // A line where the token will land.
        from !== undefined &&
          (from < index
            ? 'shadow-[inset_0_-2px_0_var(--color-primary)]'
            : 'shadow-[inset_0_2px_0_var(--color-primary)]'),
      )}
    >
      <Popover open={open} onOpenChange={(next) => setOpen(next && enabled)}>
        <PopoverTrigger asChild>
          {/* Not a button, as some browsers do not drag those. */}
          <span
            ref={(element) => {
              handle.current = element;
              drag(element);
            }}
            role='button'
            tabIndex={enabled ? 0 : -1}
            aria-disabled={!enabled}
            aria-label={`Reorder ${label}`}
            title='Drag to reorder, or click to move'
            className={cn(
              'flex h-8 w-5 shrink-0 items-center justify-center rounded text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              enabled
                ? 'cursor-grab hover:text-foreground active:cursor-grabbing'
                : 'opacity-50',
            )}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                moveTo(index + (event.key === 'ArrowUp' ? -1 : 1));
              } else if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setOpen(enabled);
              }
            }}
          >
            <GripVertical className='size-4' />
          </span>
        </PopoverTrigger>
        <PopoverContent
          align='start'
          aria-label={`Move ${label}`}
          className='flex w-auto flex-col gap-0 p-1'
        >
          {(
            [
              ['Move up', ArrowUp, index - 1],
              ['Move down', ArrowDown, index + 1],
            ] as const
          ).map(([name, Icon, to]) => (
            <Button
              key={name}
              type='button'
              variant='ghost'
              size='sm'
              disabled={to < 0 || to >= count}
              className='cursor-pointer justify-start'
              onClick={() => {
                setOpen(false);
                moveTo(to);
              }}
            >
              <Icon />
              {name}
            </Button>
          ))}
        </PopoverContent>
      </Popover>
      {children}
      <TokenActions>
        <TokenAction
          aria-label={`Delete ${label}`}
          onClick={() => onRemove(index)}
        >
          <Trash2 />
        </TokenAction>
      </TokenActions>
    </TokenRow>
  );
}
