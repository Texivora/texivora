import type { ValueLink } from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@texivora/ui/components/command';
import { Unlink } from 'lucide-react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { NewVariableLink } from './new-variable';

/**
 * Lists the variables' columns for a value, and makes a new variable. Only
 * columns of the given types are offered; a linked value can be unlinked.
 */
export function VariableList({
  types,
  value,
  onPick,
  onClose,
}: {
  types?: ColumnType[] | undefined;
  value?: ValueLink | undefined;
  onPick: (link: ValueLink | undefined) => void;
  onClose: () => void;
}) {
  const variables = useLinkableVariables();

  return (
    <>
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
                        onPick({ variable: variable.id, column: column.key })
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
              <CommandItem value='unlink' onSelect={() => onPick(undefined)}>
                <Unlink />
                Unlink
              </CommandItem>
            )}
          </CommandGroup>
        </CommandList>
      </Command>
      <div className='border-t p-1'>
        <NewVariableLink onClick={() => onClose()} />
      </div>
    </>
  );
}
