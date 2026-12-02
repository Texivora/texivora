import { detectPlatform } from '@tanstack/react-hotkeys';
import { Button } from '@texivora/ui/components/button';
import { Kbd } from '@texivora/ui/components/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { CircleHelp } from 'lucide-react';
import { useEffect, useState } from 'react';

/**
 * Explains selecting several elements. Open when annotating starts, until something
 * is selected or another tooltip opens; after that it opens from the help button.
 */
export function AnnotationHelp({
  side,
  dismissed,
}: {
  side: 'top' | 'bottom';
  dismissed: boolean;
}) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (dismissed) {
      setOpen(false);
    }
  }, [dismissed]);

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <Button
          type='button'
          size='icon-sm'
          variant='ghost'
          aria-label='Help'
          // Touch screens have no key to hold.
          className='pointer-coarse:hidden'
        >
          <CircleHelp />
        </Button>
      </TooltipTrigger>
      {/* The pointer passes through, so it never blocks what is under it. */}
      <TooltipContent
        data-feedback-ui
        side={side}
        className='pointer-events-none z-120 pointer-coarse:hidden'
      >
        Hold <Kbd>{detectPlatform() === 'mac' ? '⌘' : 'Ctrl'}</Kbd> and click to
        select several elements
      </TooltipContent>
    </Tooltip>
  );
}
