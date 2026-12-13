import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Marks the release a site serves; its children are the tooltip. */
export function LiveDot({
  children = 'Live',
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex size-5 shrink-0 cursor-default items-center justify-center',
            className,
          )}
          {...props}
        >
          <span
            aria-hidden='true'
            className='size-2 rounded-full bg-green-500'
          />
          <span className='sr-only'>Live</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{children}</TooltipContent>
    </Tooltip>
  );
}
