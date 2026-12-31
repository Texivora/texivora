import { Button } from '@texivora/button-ui-plugin';
import { type DefinedViews, defineView } from '@texivora/plugin-sdk-react';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { type ReactNode, useEffect, useEffectEvent, useRef } from 'react';
import { ViewerArea, ViewerLoading, ViewerZoom } from './index';

const zooms = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

function AreaView({
  label,
  onSize,
  scroller,
  parts,
  children,
}: {
  label: string;
  onSize?: ((area: { width: number; height: number }) => void) | undefined;
  scroller?: { current: HTMLDivElement | null } | undefined;
  parts: { root: string };
  children?: ReactNode;
}) {
  const own = useRef<HTMLDivElement>(null);
  const area = scroller ?? own;
  const resized = useEffectEvent(
    ({ width, height }: { width: number; height: number }) =>
      onSize?.({ width: Math.floor(width), height: Math.floor(height) }),
  );

  useEffect(() => {
    if (!area.current) {
      return;
    }

    const observer = new ResizeObserver(
      ([entry]) => entry && resized(entry.contentRect),
    );
    observer.observe(area.current);

    return () => observer.disconnect();
  }, [area]);

  return (
    <div
      ref={area}
      role='document'
      aria-label={label}
      // Someone without a mouse scrolls it with the keyboard.
      // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls
      tabIndex={0}
      className={cn(
        // The bar of a scrollbar changes no size, so that nothing jumps.
        'min-h-0 flex-1 overflow-auto bg-muted/40 p-4 outline-none [scrollbar-gutter:stable]',
        parts.root,
      )}
    >
      {children}
    </div>
  );
}

function ZoomView({
  zoom,
  onZoom,
  isDisabled = false,
  parts,
}: {
  zoom: number;
  onZoom: (zoom: number) => void;
  isDisabled?: boolean | undefined;
  parts: { root: string };
}) {
  const smaller = zooms.findLast((other) => other < zoom);
  const larger = zooms.find((other) => other > zoom);

  return (
    <div className={cn('flex items-center gap-1', parts.root)}>
      <Button
        isIconOnly
        icon='minus'
        look='ghost'
        size='small'
        label='Zoom out'
        isDisabled={isDisabled || !smaller}
        onPress={() => smaller && onZoom(smaller)}
      />
      <span className='w-10 text-center tabular-nums'>
        {Math.round(zoom * 100)}%
      </span>
      <Button
        isIconOnly
        icon='plus'
        look='ghost'
        size='small'
        label='Zoom in'
        isDisabled={isDisabled || !larger}
        onPress={() => larger && onZoom(larger)}
      />
    </div>
  );
}

function LoadingView({ parts }: { parts: { root: string } }) {
  return (
    <Skeleton className={cn('mx-auto h-full w-full max-w-4xl', parts.root)} />
  );
}

/** What draws the parts that are more than elements, for the host. */
export const views: readonly DefinedViews[] = [
  defineView(ViewerArea, AreaView),
  defineView(ViewerZoom, ZoomView),
  defineView(ViewerLoading, LoadingView),
];
