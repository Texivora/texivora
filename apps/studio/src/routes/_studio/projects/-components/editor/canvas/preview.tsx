import { useHotkey } from '@tanstack/react-hotkeys';
import { cn } from '@texivora/ui/lib/utils';
import { useDragLayer } from 'react-dnd';
import { type CanvasDragItem, canvasElementType } from './drag';
import { snapMovement } from './geometry';

export function CanvasDragPreview() {
  const { dragging, item, offset } = useDragLayer((monitor) => ({
    dragging:
      monitor.isDragging() && monitor.getItemType() === canvasElementType,
    item: monitor.getItem<CanvasDragItem>(),
    offset: monitor.getDifferenceFromInitialOffset(),
  }));

  useHotkey(
    'Escape',
    () => {
      if (item) {
        item.cancelled = true;
      }
    },
    { enabled: dragging, ignoreInputs: false },
  );

  if (!dragging || !item || !offset || item.cancelled) {
    return null;
  }

  const snapped = snapMovement(
    item.pageBounds,
    item.nodes,
    item.targets,
    offset,
  );
  // Going into a stack, the insertion line shows where it lands, so the
  // elements follow the pointer without free-position snapping.
  const delta = item.insertingInto
    ? { ...snapped, x: offset.x, y: offset.y, guides: {} }
    : snapped;

  return (
    <div aria-hidden className='pointer-events-none fixed inset-0 z-50'>
      {(delta.guides.spacingX !== undefined ||
        delta.guides.spacingY !== undefined) && (
        <span
          data-spacing-guide
          className='absolute rounded bg-fuchsia-600 px-1.5 py-0.5 text-[10px] text-white'
          style={{
            left: item.nodes[0]!.left + delta.x,
            top: item.nodes[0]!.top + delta.y - 22,
          }}
        >
          {Math.round(
            (delta.guides.spacingX ?? delta.guides.spacingY ?? 0) / item.scale,
          )}{' '}
          px
        </span>
      )}
      {delta.guides.x !== undefined && (
        <div
          data-alignment-guide='x'
          className='absolute inset-y-0 w-px bg-fuchsia-500'
          style={{ left: delta.guides.x }}
        />
      )}
      {delta.guides.y !== undefined && (
        <div
          data-alignment-guide='y'
          className='absolute inset-x-0 h-px bg-fuchsia-500'
          style={{ top: delta.guides.y }}
        />
      )}
      {item.nodes.map((selected) => (
        <div
          key={selected.node.id}
          data-drag-preview={selected.node.id}
          className={cn(
            'absolute border-2 border-primary bg-primary/15',
            selected.node.type === 'circle' && 'rounded-full',
          )}
          style={{
            transform: `translate(${selected.left + delta.x}px, ${selected.top + delta.y}px)`,
            width: selected.width,
            height: selected.height,
          }}
        />
      ))}
    </div>
  );
}
