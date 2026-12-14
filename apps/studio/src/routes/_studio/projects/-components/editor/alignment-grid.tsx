import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A 3 by 3 grid of positions, laid out as they sit in a box. */
export function AlignmentGrid({
  className,
  ...props
}: ComponentProps<'fieldset'>) {
  return (
    <fieldset
      className={cn(
        'grid size-16 shrink-0 grid-cols-3 grid-rows-3 gap-0.5 rounded-md bg-muted p-1',
        className,
      )}
      {...props}
    />
  );
}

/**
 * One position in an AlignmentGrid. `active` marks the position in use;
 * `aligned` marks one that shares the cross-axis alignment when the stack
 * spaces its children out instead.
 */
export function AlignmentGridCell({
  active,
  aligned,
  className,
  ...props
}: ComponentProps<typeof Button> & { active?: boolean; aligned?: boolean }) {
  return (
    <Button
      type='button'
      variant='ghost'
      aria-pressed={active ?? false}
      className={cn(
        'size-auto min-h-0 cursor-pointer rounded-sm p-0 hover:bg-background/70',
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          'size-1 rounded-full bg-muted-foreground/40',
          aligned && 'size-1.5 bg-muted-foreground',
          active && 'size-2 bg-primary',
        )}
      />
    </Button>
  );
}
