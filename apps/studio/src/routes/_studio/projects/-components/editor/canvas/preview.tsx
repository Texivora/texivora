import { cn } from '@texivora/ui/lib/utils';
import { useDragLayer } from 'react-dnd';
import { type CanvasDragItem, canvasElementType } from './drag';

export function CanvasDragPreview() {
  const { dragging, item, offset } = useDragLayer((monitor) => ({
    dragging:
      monitor.isDragging() && monitor.getItemType() === canvasElementType,
    item: monitor.getItem<CanvasDragItem>(),
    offset: monitor.getDifferenceFromInitialOffset(),
  }));

  if (!dragging || !item || !offset) {
    return null;
  }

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
            transform: `translate(${selected.left + offset.x}px, ${selected.top + offset.y}px)`,
            width: selected.width,
            height: selected.height,
          }}
        />
      ))}
    </div>
  );
}
