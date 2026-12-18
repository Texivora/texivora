import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import type { ComponentProps } from 'react';

/** One icon of the bar, named by its tooltip; filled while it links data. */
export function BarButton({
  label,
  active = false,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-xs'
          variant={active ? 'secondary' : 'ghost'}
          aria-label={label}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side='right'>{label}</TooltipContent>
    </Tooltip>
  );
}
