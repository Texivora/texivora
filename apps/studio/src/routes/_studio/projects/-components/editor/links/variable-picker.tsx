import { Link } from '@tanstack/react-router';
import type { ValueLink } from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@texivora/ui/components/command';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Plus, Unlink } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';

/**
 * Picks a variable's column for a value, or makes a new variable. Only
 * columns of the given types are offered; a linked value can be unlinked.
 */
export function VariablePicker({
  label,
  types,
  value,
  children,
  onPick,
}: {
  label: string;
  types?: ColumnType[] | undefined;
  value?: ValueLink | undefined;
  /** The button that opens it. */
  children: ReactNode;
  onPick: (link: ValueLink | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const variables = useLinkableVariables();

  function pick(link: ValueLink | undefined) {
    setOpen(false);
    onPick(link);
  }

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
        <Command>
          <CommandInput placeholder='Find a value…' aria-label='Find a value' />
          <CommandList>
            <CommandEmpty>No values match.</CommandEmpty>
            {variables.map(({ variable, columns }) => {
              const offered = columns.filter(
                (column) => !types || types.includes(column.type),
              );

              return (
                offered.length > 0 && (
                  <CommandGroup key={variable.id} heading={variable.name}>
                    {offered.map((column) => (
                      <CommandItem
                        key={column.key}
                        value={`${variable.name} ${column.name} ${variable.id} ${column.key}`}
                        onSelect={() =>
                          pick({ variable: variable.id, column: column.key })
                        }
                      >
                        {column.name}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                )
              );
            })}
            <CommandGroup>
              {value && (
                <CommandItem value='unlink' onSelect={() => pick(undefined)}>
                  <Unlink />
                  Unlink
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
        <div className='border-t p-1'>
          <Button
            asChild
            variant='ghost'
            size='sm'
            className='h-7 w-full justify-start px-2 text-xs'
          >
            <Link
              to='.'
              resetScroll={false}
              search={(previous) => ({ ...previous, variable: 'new' })}
              onClick={() => setOpen(false)}
            >
              <Plus />
              New variable
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
