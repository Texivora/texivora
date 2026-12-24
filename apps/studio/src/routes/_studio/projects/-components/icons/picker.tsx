import type { IconRef } from '@texivora/kernel';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { type ReactNode, useState } from 'react';
import { IconSearch } from './search';

/** Chooses an icon from the packs the project has installed. */
export function IconPicker({
  onPick,
  children,
}: {
  onPick: (icon: IconRef) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent aria-label='Icons' className='p-3' side='top'>
        <IconSearch
          onPick={(icon) => {
            setOpen(false);
            onPick(icon);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
