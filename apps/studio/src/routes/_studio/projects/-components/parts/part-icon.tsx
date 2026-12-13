import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Sizes the icon it is given, the part's icon at the call site. */
export function PartIcon({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 [&_svg]:size-4', className)}
      {...props}
    />
  );
}
