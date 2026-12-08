import { cn } from '@texivora/ui/lib/utils';
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export function CanvasViewport({
  children,
  zoom,
  onZoom,
  label,
  centered = true,
}: {
  children: ReactNode;
  zoom?: number | undefined;
  onZoom: (zoom: number | undefined) => void;
  label: string;
  centered?: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<{
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [fit, setFit] = useState(0.5);
  const scale = zoom ?? fit;

  useLayoutEffect(() => {
    const box = viewport.current!;
    const board = content.current!;

    function measure() {
      const next = Math.max(
        0.05,
        Math.min(
          4,
          (box.clientWidth - 64) / Math.max(1, board.offsetWidth),
          (box.clientHeight - 120) / Math.max(1, board.offsetHeight),
        ),
      );
      setFit(next);
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(board);

    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const point = anchor.current;
    const box = viewport.current;
    const board = content.current;

    if (point && box && board) {
      const bounds = board.getBoundingClientRect();
      box.scrollLeft += bounds.left + point.x * scale - point.clientX;
      box.scrollTop += bounds.top + point.y * scale - point.clientY;
      anchor.current = null;
    }
  }, [scale]);

  useEffect(() => {
    const box = viewport.current!;

    function wheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }

      event.preventDefault();
      const bounds = content.current!.getBoundingClientRect();
      anchor.current = {
        x: (event.clientX - bounds.left) / scale,
        y: (event.clientY - bounds.top) / scale,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      const delta =
        event.deltaY *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? box.clientHeight
            : 1);
      onZoom(
        Math.round(
          Math.max(0.05, Math.min(4, scale * Math.exp(-delta * 0.002))) * 10000,
        ) / 10000,
      );
    }

    box.addEventListener('wheel', wheel, { passive: false });

    return () => box.removeEventListener('wheel', wheel);
  }, [scale, onZoom]);

  return (
    <div
      ref={viewport}
      role='region'
      aria-label={label}
      data-canvas-viewport
      data-zoom={scale}
      className='min-h-0 min-w-0 flex-1 overflow-auto bg-muted/40'
    >
      <div
        className={cn(
          'flex min-h-full min-w-full w-max p-8 pb-24',
          centered && 'items-center justify-center',
        )}
      >
        <div ref={content} className='w-max shrink-0' style={{ zoom: scale }}>
          {children}
        </div>
      </div>
    </div>
  );
}
