import {
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/**
 * Tooltip trigger for feedback actions. The span keeps the tooltip working while the
 * wrapped button is disabled.
 */
export function FeedbackHintTrigger({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <TooltipTrigger asChild>
      <span className={cn('inline-flex', className)} {...props} />
    </TooltipTrigger>
  );
}

/** Tooltip content above the feedback panel and the review dialog. */
export function FeedbackHintContent({
  side = 'top',
  className,
  ...props
}: ComponentProps<typeof TooltipContent>) {
  return (
    <TooltipContent
      data-feedback-ui
      side={side}
      className={cn('z-120', className)}
      {...props}
    />
  );
}
