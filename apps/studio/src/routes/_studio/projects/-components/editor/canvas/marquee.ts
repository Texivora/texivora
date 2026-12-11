import { type MouseEvent, type PointerEvent, useRef, useState } from 'react';

export function useMarquee({
  enabled,
  selectedIds,
  onSelection,
}: {
  enabled: boolean;
  selectedIds: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
}) {
  const origin = useRef<{
    x: number;
    y: number;
    pointer: number;
    selected: string[];
    dragging: boolean;
  } | null>(null);
  const consumed = useRef(false);
  const [box, setBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || !event.shiftKey || event.button !== 0 || !onSelection) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    consumed.current = true;
    origin.current = {
      x: event.clientX,
      y: event.clientY,
      pointer: event.pointerId,
      selected: selectedIds,
      dragging: false,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = origin.current;

    if (!start || start.pointer !== event.pointerId) {
      return false;
    }

    event.stopPropagation();

    if (!start.dragging) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 4) {
        return true;
      }

      // Capture only once this is a drag: capturing on press would retarget
      // the click, and Shift-click must still toggle the clicked element.
      start.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const scale = bounds.width / event.currentTarget.offsetWidth || 1;
    setBox({
      x: (Math.min(start.x, event.clientX) - bounds.left) / scale,
      y: (Math.min(start.y, event.clientY) - bounds.top) / scale,
      width: Math.abs(event.clientX - start.x) / scale,
      height: Math.abs(event.clientY - start.y) / scale,
    });

    return true;
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const start = origin.current;

    if (!start || start.pointer !== event.pointerId) {
      return false;
    }

    event.stopPropagation();
    origin.current = null;
    setBox(null);

    if (!start.dragging) {
      consumed.current = false;

      return true;
    }

    const left = Math.min(start.x, event.clientX);
    const right = Math.max(start.x, event.clientX);
    const top = Math.min(start.y, event.clientY);
    const bottom = Math.max(start.y, event.clientY);
    const ids = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[data-element-id]'),
    ]
      .filter((element) => {
        const bounds = element.getBoundingClientRect();

        return (
          element.getAttribute('aria-label') !== 'Page bounds' &&
          !element.hasAttribute('data-hidden-part') &&
          bounds.right >= left &&
          bounds.left <= right &&
          bounds.bottom >= top &&
          bounds.top <= bottom
        );
      })
      .map((element) => element.dataset.elementId!);
    onSelection?.([...new Set([...start.selected, ...ids])]);

    return true;
  }

  function cancel() {
    origin.current = null;
    setBox(null);
  }

  function consumeClick(event: MouseEvent<HTMLDivElement>) {
    if (consumed.current) {
      consumed.current = false;
      event.stopPropagation();
    }
  }

  return { box, begin, move, finish, cancel, consumeClick };
}
