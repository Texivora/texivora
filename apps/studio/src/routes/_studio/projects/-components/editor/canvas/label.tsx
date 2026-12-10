import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useContext } from 'react';
import { CanvasScaleContext } from './scale';

/** Content above a board that keeps its size at any zoom. */
export function CanvasLabel({
  className,
  style,
  ...props
}: ComponentProps<'div'>) {
  const scale = useContext(CanvasScaleContext);

  return (
    <div
      className={cn('mb-2 flex w-max items-center', className)}
      style={{ ...style, zoom: 1 / scale }}
      {...props}
    />
  );
}
