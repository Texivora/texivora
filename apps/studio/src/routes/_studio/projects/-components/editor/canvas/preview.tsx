import { cn } from '@texivora/ui/lib/utils';
import { useDragLayer } from 'react-dnd';
import { type CanvasDragItem, canvasElementType } from './drag';

export function CanvasDragPreview() {
  const { dragging, item, offset } = useDragLayer((monitor) => ({
    dragging:
      monitor.isDragging() && monitor.getItemType() === canvasElementType,
    item: monitor.getItem<CanvasDragItem>(),
    offset: monitor.getSourceClientOffset(),
  }));

  if (!dragging || !item || !offset) {
    return null;
  }

  return (
    <div aria-hidden className='pointer-events-none fixed inset-0 z-50'>
      <div
        className={cn(
          'absolute border-2 border-primary bg-primary/15',
          item.node.type === 'circle' && 'rounded-full',
        )}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px)`,
          width: item.width,
          height: item.height,
        }}
      />
    </div>
  );
}
