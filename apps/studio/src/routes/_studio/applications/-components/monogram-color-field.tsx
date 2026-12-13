import { Button } from '@texivora/ui/components/button';
import { RadioGroupItem } from '@texivora/ui/components/radio-group';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A round preset swatch. Pass its color as a background style or class. */
export function MonogramColorSwatch({
  className,
  ...props
}: ComponentProps<typeof RadioGroupItem>) {
  return (
    <RadioGroupItem
      className={cn(
        'size-8 rounded-full border data-[state=checked]:outline-2 data-[state=checked]:outline-offset-2 data-[state=checked]:outline-solid data-[state=checked]:outline-foreground',
        className,
      )}
      {...props}
    />
  );
}

/**
 * The round custom color button. Inside a `group/swatches`, it is outlined while no
 * preset swatch is checked.
 */
export function MonogramCustomColorButton({
  type = 'button',
  variant = 'outline',
  size = 'icon',
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      className={cn(
        'flex size-8 cursor-pointer items-center justify-center rounded-full border bg-background outline-2 outline-offset-2 outline-foreground focus-visible:ring-2 focus-visible:ring-ring group-has-[[data-state=checked]]/swatches:outline-none',
        className,
      )}
      {...props}
    />
  );
}
