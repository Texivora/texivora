import { SelectTrigger } from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A compact, full-width select trigger for inspector rows. */
export function InspectorSelectTrigger({
  size = 'sm',
  className,
  ...props
}: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      size={size}
      className={cn('w-full cursor-pointer text-xs', className)}
      {...props}
    />
  );
}
