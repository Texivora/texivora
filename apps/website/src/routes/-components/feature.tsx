import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A term and its description, inside a `dl`. */
export function Feature({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('space-y-2', className)} {...props} />;
}

export function FeatureTitle({ className, ...props }: ComponentProps<'dt'>) {
  return (
    <dt
      className={cn(
        'flex items-center gap-2.5 text-lg font-semibold [&_svg]:size-5 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  );
}

export function FeatureDescription({
  className,
  ...props
}: ComponentProps<'dd'>) {
  return (
    <dd
      className={cn(
        'leading-relaxed text-pretty text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
