import { getRouteApi } from '@tanstack/react-router';
import { appComponents, type Component } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Component as ComponentIcon } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { useComponents } from '../../../-hooks/components';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/**
 * Places a copy of one of the app's components. A main design cannot hold a
 * copy of its own component.
 */
export function ComponentPicker({
  onPick,
  children,
}: {
  onPick: (component: Component) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const picked = useRef(false);
  const { partId } = pageRoute.useParams();
  const { component: designing } = pageRoute.useSearch();
  const { document } = useComponents();
  const available = appComponents(document, partId).filter(
    (item) => item.id !== designing,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        aria-label='Components'
        side='top'
        className='flex max-h-80 w-60 flex-col gap-2 p-2'
        onCloseAutoFocus={(event) => {
          // The new copy is worked on next. Focus going back to the button
          // would close a panel of its action bar opened in the meantime.
          if (picked.current) {
            event.preventDefault();
            picked.current = false;
          }
        }}
      >
        <PopoverHeader className='px-1'>
          <PopoverTitle className='text-xs'>Components</PopoverTitle>
        </PopoverHeader>
        {available.length === 0 ? (
          <p className='px-1 pb-1 text-xs text-muted-foreground'>
            Select an element and choose Make component in its bar to make one.
          </p>
        ) : (
          <ul className='flex flex-col overflow-y-auto'>
            {available.map((item) => (
              <li key={item.id}>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='w-full cursor-pointer justify-start text-xs'
                  onClick={() => {
                    picked.current = true;
                    setOpen(false);
                    onPick(item);
                  }}
                >
                  <ComponentIcon className='size-3.5' />
                  {item.name}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
