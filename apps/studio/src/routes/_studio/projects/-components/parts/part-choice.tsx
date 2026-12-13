import { RadioGroupItem } from '@texivora/ui/components/radio-group';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A selectable card in the Add to project choice. */
export function PartChoice({
  className,
  ...props
}: ComponentProps<typeof RadioGroupItem>) {
  return (
    <RadioGroupItem
      className={cn(
        'flex w-full items-start gap-3 rounded-md border p-3 text-left hover:bg-accent/50 data-[state=checked]:border-primary data-[state=checked]:bg-accent',
        className,
      )}
      {...props}
    />
  );
}

export function PartChoiceContent({
  className,
  ...props
}: ComponentProps<'span'>) {
  return <span className={cn('space-y-0.5', className)} {...props} />;
}

export function PartChoiceTitle({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span className={cn('block text-sm font-medium', className)} {...props} />
  );
}

export function PartChoiceDescription({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('block text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}
