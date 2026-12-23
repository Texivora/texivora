import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import { useNumberDrag } from './number-drag';

/**
 * A compact inspector number field, changed by typing or by dragging across
 * it; every default can be overridden.
 */
export function NumberInput({
  type = 'number',
  step = 'any',
  min = 0,
  className,
  ...props
}: ComponentProps<typeof Input>) {
  const drag = useNumberDrag();

  return (
    <Input
      type={type}
      step={step}
      min={min}
      className={cn(
        'h-8 cursor-ew-resize bg-muted/60 text-xs focus:cursor-text data-dragging:cursor-ew-resize data-dragging:select-none',
        className,
      )}
      {...drag}
      {...props}
    />
  );
}
