import type { PageNode } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { RotateCw } from 'lucide-react';
import { useRef } from 'react';

type RotationDrag = {
  center: { x: number; y: number };
  angle: number;
  rotation: number;
};

/** Holding Shift turns in steps of this many degrees. */
const snapStep = 15;

/** The angle from a point to the pointer, 0 being straight up. */
function pointerAngle(center: { x: number; y: number }, x: number, y: number) {
  return (Math.atan2(y - center.y, x - center.x) * 180) / Math.PI + 90;
}

/** Keeps an angle within -180 and 180 degrees, to two decimals. */
function normalized(angle: number) {
  const turned = ((((angle + 180) % 360) + 360) % 360) - 180;

  return Math.round(turned * 100) / 100;
}

/**
 * Turns the selected element around its center by dragging, as in Figma.
 * Shift snaps to 15 degree steps.
 */
export function RotateHandle({
  node,
  onChange,
}: {
  node: PageNode;
  onChange: (node: PageNode) => void;
}) {
  const start = useRef<RotationDrag | null>(null);

  return (
    <Button
      type='button'
      variant='outline'
      size='icon-xs'
      aria-label='Rotate'
      data-rotate
      draggable={false}
      className='absolute left-1/2 z-10 size-5 -translate-x-1/2 cursor-grab touch-none rounded-full border-primary bg-background p-0 text-primary active:cursor-grabbing'
      style={{ top: -28 }}
      onPointerDown={(event) => {
        event.stopPropagation();
        event.preventDefault();
        const element =
          event.currentTarget.closest<HTMLElement>('[data-element-id]');

        if (!element) {
          return;
        }

        // The middle of a turned box is still the middle of its bounds.
        const bounds = element.getBoundingClientRect();
        const center = {
          x: bounds.left + bounds.width / 2,
          y: bounds.top + bounds.height / 2,
        };
        start.current = {
          center,
          angle: pointerAngle(center, event.clientX, event.clientY),
          rotation: node.rotation ?? 0,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const drag = start.current;

        if (!drag) {
          return;
        }

        let rotation =
          drag.rotation +
          pointerAngle(drag.center, event.clientX, event.clientY) -
          drag.angle;

        if (event.shiftKey) {
          rotation = Math.round(rotation / snapStep) * snapStep;
        }

        const next = normalized(rotation);
        const { rotation: _previous, ...rest } = node;
        onChange(next === 0 ? rest : { ...rest, rotation: next });
      }}
      onPointerUp={() => {
        start.current = null;
      }}
      onPointerCancel={() => {
        start.current = null;
      }}
      onClick={(event) => event.stopPropagation()}
    >
      <RotateCw className='size-3' />
    </Button>
  );
}
