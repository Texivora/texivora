import { Kbd } from '@texivora/ui/components/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';

/**
 * Hover/focus tooltip naming an action and, when given, its hotkeys. The span trigger
 * keeps the tooltip working while the wrapped button is disabled.
 */
export function FeedbackHint({
  label,
  keys = [],
  side = 'top',
  className,
  children,
}: {
  label: string;
  keys?: string[];
  side?: 'top' | 'bottom';
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('inline-flex', className)}>{children}</span>
      </TooltipTrigger>
      {/* Above the feedback panel and the review dialog. */}
      <TooltipContent data-feedback-ui side={side} className='z-120'>
        {label}
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </TooltipContent>
    </Tooltip>
  );
}
