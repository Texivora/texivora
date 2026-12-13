'use client';

import { buttonVariants } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type * as React from 'react';

/** A segmented group of toggles; the chosen item is raised. */
function ToggleGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot='toggle-group'
      className={cn('flex rounded-md bg-muted/60 p-0.5', className)}
      {...props}
    />
  );
}

function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot='toggle-group-item'
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
        'cursor-pointer data-[state=on]:bg-background data-[state=on]:shadow-xs',
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
