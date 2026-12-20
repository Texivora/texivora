import type { QueryCollection } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Rows3 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useCollections } from '../../../-hooks/collections';

/** Places a list of one of the project's collections. */
export function CollectionPicker({
  onPick,
  children,
}: {
  onPick: (collection: QueryCollection) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const collections = useCollections();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        side='top'
        className='flex max-h-80 w-60 flex-col gap-2 p-2'
      >
        <PopoverHeader className='px-1'>
          <PopoverTitle className='text-xs'>Show a collection</PopoverTitle>
        </PopoverHeader>
        {collections.length === 0 ? (
          <p className='px-1 pb-1 text-xs text-muted-foreground'>
            Make a collection on the Data page to show its items here.
          </p>
        ) : (
          <ul className='flex flex-col overflow-y-auto'>
            {collections.map((item) => (
              <li key={item.id}>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='w-full cursor-pointer justify-start text-xs'
                  onClick={() => {
                    setOpen(false);
                    onPick(item);
                  }}
                >
                  <Rows3 className='size-3.5' />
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
