import { useHotkey } from '@tanstack/react-hotkeys';
import { cn } from '@texivora/ui/lib/utils';
import { useDragLayer } from 'react-dnd';
import { type CanvasDragItem, canvasElementType } from './drag';
import { constrainMovement } from './geometry';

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

  const delta = constrainMovement(item.pageBounds, item.nodes, offset);

  return (
    <div aria-hidden className='pointer-events-none fixed inset-0 z-50'>
      {item.nodes.map((selected) => (
        <div
          key={selected.node.id}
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
