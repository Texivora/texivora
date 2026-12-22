import type { ValueLink } from '@texivora/kernel';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { type ReactNode, useState } from 'react';
import { VariableList } from './variable-list';

/** Picks a variable's column for a value from a popover. */
export function VariablePicker({
  label,
  value,
  children,
  onPick,
}: {
  label: string;
  value?: ValueLink | undefined;
  /** The button that opens it. */
  children: ReactNode;
  onPick: (link: ValueLink | undefined) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-56 gap-0 p-0 text-xs'
        // Focus stays off the opening button, so its tooltip stays shut.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <PopoverTitle className='sr-only'>{label}</PopoverTitle>
        <VariableList
          value={value}
          onClose={() => setOpen(false)}
          onPick={(link) => {
            setOpen(false);
            onPick(link);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
