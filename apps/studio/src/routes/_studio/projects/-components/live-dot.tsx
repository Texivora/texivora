import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';

/** Marks the release a site serves, with a tooltip that says so. */
export function LiveDot({ label = 'Live' }: { label?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className='inline-flex size-5 shrink-0 cursor-default items-center justify-center'>
          <span
            aria-hidden='true'
            className='size-2 rounded-full bg-green-500'
          />
          <span className='sr-only'>Live</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
