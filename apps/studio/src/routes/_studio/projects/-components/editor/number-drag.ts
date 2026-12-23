import { type PointerEvent, useRef } from 'react';

/** How far the pointer moves before a press on a field becomes a drag. */
const threshold = 4;

type Drag = { x: number; value: number; fast: boolean; moving: boolean };

/** The value a drag reaches, on the field's own steps and within its limits. */
export function draggedValue(
  input: Pick<HTMLInputElement, 'min' | 'max' | 'step'>,
  from: number,
  distance: number,
  fast: boolean,
) {
  const step = Number(input.step) || 1;
  const moved = from + Math.round(distance) * step * (fast ? 10 : 1);
  const min = input.min === '' ? -Infinity : Number(input.min);
  const max = input.max === '' ? Infinity : Number(input.max);

  // Decimal steps add up to values such as 0.30000000000000004.
  return Number(Math.min(max, Math.max(min, moved)).toFixed(4));
}

/**
 * Lets a number field change by dragging across it: right raises the value,
 * left lowers it, and Shift moves ten steps at a time. A press without a
 * drag still places the caret. The field reports each value as if typed.
 */
export function useNumberDrag() {
  const drag = useRef<Drag | null>(null);

  function end(event: PointerEvent<HTMLInputElement>) {
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  return {
    onPointerDown(event: PointerEvent<HTMLInputElement>) {
      const input = event.currentTarget;

      // Touch scrolls the panel instead.
      if (event.button === 0 && event.pointerType !== 'touch') {
        drag.current = {
          x: event.clientX,
          value: Number.isFinite(input.valueAsNumber)
            ? input.valueAsNumber
            : Math.max(0, Number(input.min)),
          fast: event.shiftKey,
          moving: false,
        };
      }
    },
    onPointerMove(event: PointerEvent<HTMLInputElement>) {
      const input = event.currentTarget;
      const current = drag.current;

      // A press released outside the field never told it.
      if (!current || event.buttons === 0) {
        drag.current = null;

        return;
      }

      if (!current.moving) {
        if (Math.abs(event.clientX - current.x) < threshold) {
          return;
        }

        current.moving = true;
        current.x = event.clientX;
        input.setPointerCapture(event.pointerId);
        input.dataset.dragging = '';
        // Otherwise the browser selects the digits the pointer crosses.
        input.blur();
      }

      // Shift changes the speed from here on, not of what was dragged before.
      if (current.fast !== event.shiftKey) {
        current.fast = event.shiftKey;
        current.x = event.clientX;

        if (Number.isFinite(input.valueAsNumber)) {
          current.value = input.valueAsNumber;
        }
      }

      const next = draggedValue(
        input,
        current.value,
        event.clientX - current.x,
        event.shiftKey,
      );

      if (next !== input.valueAsNumber) {
        input.valueAsNumber = next;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
