'use client';

import { cn } from '@texivora/ui/lib/utils';
import { Progress as ProgressPrimitive } from 'radix-ui';
import * as React from 'react';

/** A bar that fills up to `value`, or pulses while `value` is null. */
function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  const indeterminate = value === null || value === undefined;

  return (
    <ProgressPrimitive.Root
      data-slot='progress'
      value={value ?? null}
      className={cn(
        'relative h-1.5 w-full overflow-hidden rounded-full bg-primary/20',
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot='progress-indicator'
        className={cn(
          'h-full w-full flex-1 bg-primary transition-transform motion-reduce:transition-none',
          indeterminate && 'animate-pulse motion-reduce:animate-none',
        )}
        style={{
          transform: `translateX(-${indeterminate ? 60 : 100 - value}%)`,
        }}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
