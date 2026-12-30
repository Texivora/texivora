import type { PageElement } from '@texivora/editor-plugin/elements';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { type ReactNode, useRef, useState } from 'react';
import { usePageElements } from '../../-hooks/page-elements';

/** Places something that a plugin draws. */
export function PluginElementPicker({
  onPick,
  children,
}: {
  onPick: (element: PageElement) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const picked = useRef(false);
  const elements = usePageElements();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        aria-label='Elements'
        side='top'
        className='flex max-h-80 w-72 flex-col gap-2 p-2'
        onCloseAutoFocus={(event) => {
          // The new element is worked on next, so the button gets no focus.
          if (picked.current) {
            event.preventDefault();
            picked.current = false;
          }
        }}
      >
        <PopoverHeader className='px-1'>
          <PopoverTitle className='text-xs'>Elements</PopoverTitle>
        </PopoverHeader>
        <ul className='flex flex-col overflow-y-auto'>
          {elements.map((element) => (
            <li key={element.id}>
              <Button
                type='button'
                variant='ghost'
                className='h-auto w-full cursor-pointer flex-col items-start gap-0.5 px-2 py-1.5 text-start whitespace-normal'
                onClick={() => {
                  picked.current = true;
                  setOpen(false);
                  onPick(element);
                }}
              >
                <span className='text-xs'>{element.label}</span>
                <span className='text-xs font-normal text-muted-foreground'>
                  {element.description}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
