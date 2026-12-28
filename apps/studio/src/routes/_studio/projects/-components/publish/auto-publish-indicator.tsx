import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Zap } from 'lucide-react';

/** Marks the Publish button while each save publishes the site. */
export function AutoPublishIndicator() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span data-testid='auto-publish-indicator' className='inline-flex'>
          <Zap className='size-3.5 fill-current text-amber-500' />
        </span>
      </TooltipTrigger>
      {/* Above, it would cover the Save button when the bar wraps. */}
      <TooltipContent side='bottom'>
        Auto publish is on: saving by hand publishes the site, unless autosaved
        changes are waiting for you to publish.
      </TooltipContent>
    </Tooltip>
  );
}
