import type { SizeClass } from '@texivora/kernel';
import { cn } from '@texivora/ui/lib/utils';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { previewWindow } from '../../../-utils/size-preview';
import { CanvasViewportContext } from './overlay';
import { CanvasScaleContext } from './scale';
import { PreviewWindowContext } from './window';

export function CanvasViewport({
  children,
  zoom,
  onZoom,
  label,
  centered = true,
  previewSize,
}: {
  children: ReactNode;
  zoom?: number | undefined;
  onZoom: (zoom: number | undefined) => void;
  label: string;
  centered?: boolean;
  /**
   * Shows the page as its published site does in this size class: filling the
   * window, at its real size.
   */
  previewSize?: SizeClass | undefined;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [boundary, setBoundary] = useState<HTMLDivElement | null>(null);
  const captureViewport = useCallback((element: HTMLDivElement | null) => {
    viewport.current = element;
    setBoundary(element);
  }, []);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<{
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [fit, setFit] = useState(0.5);
  const pan = useRef<{
    pointer: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const [pane, setPane] = useState({ width: 0, height: 0 });
  const shown = useMemo(
    () =>
      previewSize && pane.width > 0
        ? previewWindow(previewSize, pane)
        : undefined,
    [previewSize, pane],
  );
  const scale = shown?.scale ?? zoom ?? fit;

  useLayoutEffect(() => {
    const box = viewport.current!;
    const board = content.current!;

    function measure() {
      const next = Math.max(
        0.05,
        Math.min(
          4,
          (box.clientWidth - 64) / Math.max(1, board.offsetWidth),
          (box.clientHeight - 152) /
            Math.max(
              1,
              centered ? Math.min(800, board.offsetHeight) : board.offsetHeight,
            ),
        ),
      );
      setFit(next);
      setPane((previous) =>
        previous.width === box.clientWidth &&
        previous.height === box.clientHeight
          ? previous
          : { width: box.clientWidth, height: box.clientHeight },
      );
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

      // A preview is always as large as the published page.
      if (previewSize) {
        return;
      }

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
  }, [scale, onZoom, previewSize]);

  return (
    <div
      ref={captureViewport}
      role='region'
      aria-label={label}
      data-canvas-viewport
      data-zoom={scale}
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
        }
      }}
      onPointerDownCapture={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          event.stopPropagation();
          pan.current = {
            pointer: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: event.currentTarget.scrollLeft,
            top: event.currentTarget.scrollTop,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          event.currentTarget.style.cursor = 'grabbing';
        }
      }}
      onPointerMove={(event) => {
        const start = pan.current;

        if (start?.pointer === event.pointerId) {
          event.currentTarget.scrollLeft = start.left + start.x - event.clientX;
          event.currentTarget.scrollTop = start.top + start.y - event.clientY;
        }
      }}
      onPointerUp={(event) => {
        if (pan.current?.pointer === event.pointerId) {
          pan.current = null;
          event.currentTarget.style.cursor = '';
        }
      }}
      onPointerCancel={(event) => {
        pan.current = null;
        event.currentTarget.style.cursor = '';
      }}
      className='min-h-0 min-w-0 flex-1 overflow-auto bg-muted/40'
    >
      <div
        className={cn(
          'flex min-h-full min-w-full w-max',
          shown ? 'justify-center' : 'p-8 pt-14 pb-24',
          centered && !shown && 'items-center justify-center',
        )}
      >
        <div
          ref={content}
          className='relative w-max shrink-0'
          style={{ zoom: scale }}
        >
          <CanvasViewportContext value={boundary}>
            <CanvasScaleContext value={scale}>
              <PreviewWindowContext value={shown ?? null}>
                {children}
              </PreviewWindowContext>
            </CanvasScaleContext>
          </CanvasViewportContext>
        </div>
      </div>
    </div>
  );
}
