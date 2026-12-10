import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useContext } from 'react';
import { CanvasScaleContext } from './scale';

/**
 * Content above a board that keeps its size at any zoom. It sits in the
 * canvas padding, so fitting the board to the canvas ignores it.
 */
export function CanvasLabel({
  className,
  style,
  ...props
}: ComponentProps<'div'>) {
  const scale = useContext(CanvasScaleContext);

  return (
    <div
      className={cn(
        'absolute bottom-full left-0 flex w-max items-center pb-1',
        className,
      )}
      style={{ ...style, zoom: 1 / scale }}
      {...props}
    />
  );
}
