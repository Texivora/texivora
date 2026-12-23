import { buttonVariants } from '@texivora/ui/components/button';
import { TabsTrigger } from '@texivora/ui/components/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useRef } from 'react';

/**
 * A tab of the action bar, which looks like its other buttons until its panel
 * is open. Choosing the open tab again closes its panel.
 */
export function BarTab({
  label,
  className,
  onClose,
  ...props
}: ComponentProps<typeof TabsTrigger> & {
  label: string;
  onClose: () => void;
}) {
  const wasOpen = useRef(false);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <TabsTrigger
          aria-label={label}
          className={cn(
            buttonVariants({ variant: 'ghost', size: 'icon-xs' }),
            'flex-none aria-selected:bg-secondary aria-selected:text-secondary-foreground',
            className,
          )}
          onPointerDown={(event) => {
            wasOpen.current =
              event.currentTarget.getAttribute('aria-selected') === 'true';
          }}
          onClick={(event) => {
            // A key press is a click without a pointer, and only opens it.
            if (wasOpen.current && event.detail > 0) {
              onClose();
            }
          }}
          {...props}
        />
      </TooltipTrigger>
      <TooltipContent side='right'>{label}</TooltipContent>
    </Tooltip>
  );
}
