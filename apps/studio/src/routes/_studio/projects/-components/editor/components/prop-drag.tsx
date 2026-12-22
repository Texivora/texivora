import type { ComponentProp } from '@texivora/kernel';
import { cn } from '@texivora/ui/lib/utils';
import {
  type PointerEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

/** How far the pointer moves before a press becomes a drag. */
const dragDistance = 4;

export type DropPoint = { x: number; y: number };

type PropDrag = DropPoint & { prop: ComponentProp; allowed: boolean };

/**
 * Drags a prop from its list with pointer events. Native drags are canceled
 * by browsers when their source is hidden, and the popover holding the list
 * has to clear the component underneath it.
 */
export function usePropDrag({
  canDrop,
  onDrop,
}: {
  canDrop: (point: DropPoint) => boolean;
  onDrop: (prop: ComponentProp, point: DropPoint) => void;
}) {
  const [drag, setDrag] = useState<PropDrag>();
  const pressed = useRef<(DropPoint & { prop: ComponentProp }) | undefined>(
    undefined,
  );
  const popover = useRef<HTMLElement | null>(null);
  const dragged = useRef(false);

  function stop() {
    pressed.current = undefined;
    popover.current?.style.removeProperty('opacity');
    popover.current = null;
    setDrag(undefined);
  }

  const cancel = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      // Only the drag ends; the popover stays open.
      event.preventDefault();
      event.stopPropagation();
      stop();
    }
  });
  const isDragging = drag !== undefined;

  useEffect(() => {
    if (!isDragging) {
      return;
    }

    window.addEventListener('keydown', cancel, true);

    return () => window.removeEventListener('keydown', cancel, true);
  }, [isDragging]);

  function dragHandlers(prop: ComponentProp) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        dragged.current = false;

        if (event.button !== 0 || !event.isPrimary) {
          return;
        }

        // Follows the pointer even when it leaves the row in one quick move.
        event.currentTarget.setPointerCapture(event.pointerId);
        pressed.current = { prop, x: event.clientX, y: event.clientY };
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const start = pressed.current;

        if (!start) {
          return;
        }

        const point = { x: event.clientX, y: event.clientY };

        if (
          !dragged.current &&
          Math.hypot(point.x - start.x, point.y - start.y) < dragDistance
        ) {
          return;
        }

        if (!dragged.current) {
          dragged.current = true;
          popover.current = event.currentTarget.closest<HTMLElement>(
            '[data-radix-popper-content-wrapper]',
          );
          popover.current?.style.setProperty('opacity', '0');
        }

        setDrag({ ...point, prop: start.prop, allowed: canDrop(point) });
      },
      onPointerUp(event: PointerEvent<HTMLElement>) {
        const start = pressed.current;

        if (start && dragged.current) {
          onDrop(start.prop, { x: event.clientX, y: event.clientY });
        }

        stop();
      },
      onPointerCancel: stop,
      onClickCapture(event: { stopPropagation: () => void }) {
        // The click that ends a drag does not also open the prop.
        if (dragged.current) {
          dragged.current = false;
          event.stopPropagation();
        }
      },
    };
  }

  const preview =
    drag &&
    createPortal(
      <div
        aria-hidden
        data-prop-preview={drag.allowed ? 'allowed' : 'blocked'}
        className={cn(
          'pointer-events-none fixed z-50 rounded border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-md',
          drag.allowed
            ? 'border-primary text-foreground'
            : 'text-muted-foreground opacity-70',
        )}
        style={{ left: drag.x, top: drag.y }}
      >
        {`{${drag.prop.name}}`}
      </div>,
      document.body,
    );

  return { dragHandlers, preview };
}
