import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, type CSSProperties, useRef } from 'react';
import { narrowest, widest } from './page-width';

function limited(width: number) {
  return Math.round(Math.min(widest, Math.max(narrowest, width)));
}

/**
 * The demo's page, centered on its canvas. `width` is the share of the canvas
 * a visitor dragged it to, or null while the scroll decides.
 */
export function ResizablePage({
  resizable,
  width,
  onWidthChange,
  children,
  className,
  ...props
}: ComponentProps<'div'> & {
  resizable: boolean;
  width: number | null;
  onWidthChange: (width: number) => void;
}) {
  const page = useRef<HTMLDivElement>(null);

  /** The canvas the page is centered on, without its padding. */
  function measureCanvas() {
    const canvas = page.current?.parentElement;

    if (!canvas) {
      return null;
    }

    const bounds = canvas.getBoundingClientRect();
    const style = getComputedStyle(canvas);

    return {
      center: bounds.left + bounds.width / 2,
      width:
        bounds.width -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight),
    };
  }

  /** The page's share of the canvas now, however it got it. */
  function currentWidth() {
    const canvas = measureCanvas();
    const own = page.current?.getBoundingClientRect().width ?? 0;

    return width ?? (canvas ? (own / canvas.width) * 100 : widest);
  }

  /** The share that puts the page's edge at `clientX`; both edges move. */
  function widthAt(clientX: number) {
    const canvas = measureCanvas();

    return canvas
      ? limited((Math.abs(clientX - canvas.center) / (canvas.width / 2)) * 100)
      : widest;
  }

  return (
    <div
      ref={page}
      className={cn(
        'demo-page relative mx-auto rounded-t-lg shadow-lg shadow-primary/10',
        className,
      )}
      style={
        {
          '--narrowest': `${narrowest}%`,
          ...(resizable && width !== null ? { width: `${width}%` } : {}),
        } as CSSProperties
      }
      {...props}
    >
      {children}
      {resizable && (
        <div
          role='slider'
          tabIndex={0}
          aria-label='Page width'
          aria-valuemin={narrowest}
          aria-valuemax={widest}
          aria-valuenow={width ?? narrowest}
          aria-valuetext={width === null ? 'Phone' : `${width}% of the canvas`}
          className='group absolute inset-y-0 -right-3 flex w-6 cursor-ew-resize touch-none justify-center outline-none'
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              onWidthChange(widthAt(event.clientX));
            }
          }}
          onKeyDown={(event) => {
            const change = { ArrowLeft: -5, ArrowRight: 5 }[event.key];

            if (change) {
              event.preventDefault();
              onWidthChange(limited(currentWidth() + change));
            }
          }}
        >
          <span className='mt-28 h-14 w-2 rounded-full bg-brand-orange ring-4 ring-white transition-transform group-hover:scale-110 group-focus-visible:ring-ring' />
        </div>
      )}
    </div>
  );
}
