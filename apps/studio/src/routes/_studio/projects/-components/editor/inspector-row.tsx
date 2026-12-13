import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/**
 * One line of the inspector: a label on the left and its control on the
 * right. Controls name themselves for assistive technology, so the label is
 * visual.
 */
export function InspectorRow({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-8 items-center justify-between gap-3 text-xs',
        className,
      )}
      {...props}
    />
  );
}

export function InspectorRowLabel({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('w-24 shrink-0 truncate text-muted-foreground', className)}
      {...props}
    />
  );
}

export function InspectorRowControl({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 items-center justify-end gap-1',
        className,
      )}
      {...props}
    />
  );
}
