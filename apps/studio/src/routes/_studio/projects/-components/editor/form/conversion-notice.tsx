import type { PageConversionNote } from '@texivora/kernel';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import { useState } from 'react';

const messages: Record<PageConversionNote['kind'], string> = {
  droppedLink: 'Links to layers that no longer exist were removed.',
  droppedList:
    'Containers no longer repeat for a list. Make a component of their contents and fill it from the variable.',
  viewportLength: 'Sizes in vw or vh are now fixed pixels.',
  relativeSpacing: 'Percentage spacing is now fixed pixels.',
};

/** Says what converting the page from an older format changed. */
export function ConversionNotice({ notes }: { notes: PageConversionNote[] }) {
  // Saving loads the page without notes, and the notice stays until dismissed.
  const [shown, setShown] = useState(() => [
    ...new Set(notes.map((note) => note.kind)),
  ]);

  if (!shown.length) {
    return null;
  }

  return (
    <Alert
      variant='info'
      aria-label='Page format update'
      className='shrink-0 rounded-none'
    >
      <AlertDescription className='flex flex-wrap items-center gap-2'>
        <span>
          This page was updated to the new page format.{' '}
          {shown.map((kind) => messages[kind]).join(' ')} Saving keeps these
          changes.
        </span>
        <Button
          type='button'
          variant='outline'
          size='sm'
          className='cursor-pointer'
          onClick={() => setShown([])}
        >
          Dismiss
        </Button>
      </AlertDescription>
    </Alert>
  );
}
