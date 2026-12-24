import type { PageAction } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTitle,
} from '@texivora/ui/components/popover';
import { Link } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ActionInput } from '../links/action-input';
import { useCanvasPage } from './data';

/**
 * Offers to link the words selected in a text being edited. `onLeave` ends
 * the editing when its form is left without a link.
 */
export function LinkSelection({
  box,
  onLink,
  onLeave,
}: {
  /** Where the selected words are in the window. */
  box: DOMRect;
  onLink: (action: PageAction) => void;
  onLeave: () => void;
}) {
  const page = useCanvasPage();
  const form = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Until the focus is here, the text itself ends its editing.
  const entered = useRef(false);

  function leave(event: Event) {
    event.preventDefault();

    if (entered.current) {
      onLeave();
    }
  }

  useEffect(() => {
    if (open) {
      form.current?.querySelector('input')?.focus();
    }
  }, [open]);

  return (
    <Popover open>
      <PopoverAnchor
        virtualRef={{ current: { getBoundingClientRect: () => box } }}
      />
      <PopoverContent
        ref={form}
        side='bottom'
        align='start'
        data-link-selection=''
        aria-label='Link words'
        className={open ? 'w-64 gap-2 p-3 text-xs' : 'w-auto p-1'}
        // The text keeps the focus until the form is opened.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onFocusCapture={() => {
          entered.current = true;
        }}
        onInteractOutside={leave}
        onEscapeKeyDown={leave}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {open ? (
          <>
            <PopoverTitle className='text-xs'>Link words</PopoverTitle>
            <ActionInput
              required
              action={undefined}
              document={page}
              onChange={(action) => action && onLink(action)}
            />
          </>
        ) : (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='h-7 px-2 text-xs'
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setOpen(true)}
          >
            <Link />
            Link
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
