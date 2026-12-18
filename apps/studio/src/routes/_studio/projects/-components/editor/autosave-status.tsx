import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Check, CloudOff } from 'lucide-react';

/** Where autosave stands, in the place of the Save button. */
export function AutosaveStatus({
  pending,
  failure,
  onRetry,
}: {
  /** Whether edits are waiting to be saved or being saved. */
  pending: boolean;
  failure: { kind: string; message: string } | null;
  onRetry: () => void;
}) {
  if (failure && pending) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='cursor-pointer text-destructive'
            onClick={onRetry}
          >
            <CloudOff />
            <span className='sr-only @3xl/studio-header:not-sr-only'>
              Not saved
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {failure.kind === 'offline'
            ? 'Studio cannot be reached. Your changes are kept here and saved once it can. Click to try now.'
            : `${failure.message} Click to try again.`}
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    // A fixed width, so the header stays still as the words change. Not a
    // live region: it changes with every edit, and failures are announced.
    // Smaller headers keep only the icon.
    <span
      data-testid='autosave-status'
      className='flex items-center justify-center gap-1.5 text-xs text-muted-foreground @3xl/studio-header:w-20 @3xl/studio-header:justify-start'
    >
      {pending ? (
        <Spinner className='size-3.5' />
      ) : (
        <Check aria-hidden='true' className='size-3.5' />
      )}
      <span className='sr-only @3xl/studio-header:not-sr-only'>
        {pending ? 'Saving…' : 'Saved'}
      </span>
    </span>
  );
}
