import type { ComponentProp, PropLink, ValueLink } from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@texivora/ui/components/command';
import { SquareFunction, Unlink } from 'lucide-react';
import type { ReactNode } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useProjectPermission } from '../../../-hooks/project-access';
import { useComponentProps } from '../components/use-component-props';
import { NewVariableLink } from './new-variable';

/**
 * Lists the variables' columns for a value, and makes a new variable. Only
 * columns of the given types are offered; a linked value can be unlinked.
 */
export function VariableList<Props extends boolean = false>({
  types,
  props: offersProps,
  propKinds = ['text'],
  variables: offersVariables = true,
  value,
  onPick,
  onClose,
  children,
}: {
  types?: ColumnType[] | undefined;
  /** Offers the props of the component being edited too. */
  props?: Props;
  /** The kinds of those that fit. */
  propKinds?: readonly ComponentProp['kind'][];
  variables?: boolean;
  value?: ValueLink | PropLink | undefined;
  onPick: (
    link: ValueLink | (Props extends true ? PropLink : never) | undefined,
  ) => void;
  onClose: () => void;
  /** Groups of other things to choose. */
  children?: ReactNode;
}) {
  const linkable = useLinkableVariables();
  const canEditData = useProjectPermission('editor.editData');
  const variables = offersVariables ? linkable : [];
  const { props } = useComponentProps();
  const fitting = offersProps
    ? props.filter(
        (prop) => prop.kind === undefined || propKinds.includes(prop.kind),
      )
    : [];

  return (
    <>
      <Command>
        <CommandInput placeholder='Find a value…' aria-label='Find a value' />
        <CommandList>
          <CommandEmpty>No values match.</CommandEmpty>
          {fitting.length > 0 && (
            <CommandGroup heading='Props'>
              {fitting.map((prop) => (
                <CommandItem
                  key={prop.id}
                  value={`Props ${prop.name} ${prop.id}`}
                  onSelect={() =>
                    onPick({ prop: prop.id } as Parameters<typeof onPick>[0])
                  }
                >
                  <SquareFunction />
                  {prop.name}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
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
          {children}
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
      {offersVariables && canEditData && (
        <div className='border-t p-1'>
          <NewVariableLink onClick={() => onClose()} />
        </div>
      )}
    </>
  );
}
