import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A compact inspector number field; every default can be overridden. */
export function NumberInput({
  type = 'number',
  step = 'any',
  min = 0,
  className,
  ...props
}: ComponentProps<typeof Input>) {
  return (
    <Input
      type={type}
      step={step}
      min={min}
      className={cn('h-8 bg-muted/60 text-xs', className)}
      {...props}
    />
  );
}
