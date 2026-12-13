'use client';

import { buttonVariants } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type * as React from 'react';

/**
 * A row of choices drawn as joined buttons; the checked item is raised. It is a
 * radio group, so the arrow keys move between items and select them.
 */
function SegmentedControl({
  orientation = 'horizontal',
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot='segmented-control'
      orientation={orientation}
      className={cn('flex rounded-md bg-muted/60 p-0.5', className)}
      {...props}
    />
  );
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot='segmented-control-item'
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
        // aria-checked, since a tooltip trigger around an item replaces its data-state.
        'cursor-pointer aria-checked:bg-background aria-checked:shadow-xs',
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
