import type { ElementField } from '@texivora/editor-plugin/elements';
import {
  type ComponentProp,
  isPropLink,
  type PluginNode,
  type PropLink,
  type ValueLink,
} from '@texivora/kernel';
import type { ColumnType } from '@texivora/queries';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { Braces, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useLinkableVariables } from '../../../-hooks/linkable-variables';
import { useComponentProps } from '../components/use-component-props';
import { VariableList } from './variable-list';

type ElementLink = NonNullable<PluginNode['data']>[string];

/** What data has to be for a field, and which props of a component fit. */
const fitting: Record<
  ElementField['type'],
  { types?: ColumnType[]; props: ComponentProp['kind'][] }
> = {
  text: {
    types: [
      'text',
      'long-text',
      'formatted',
      'number',
      'date',
      'datetime',
      'choice',
      'link',
    ],
    props: ['text', 'link'],
  },
  choice: { types: ['text', 'choice'], props: ['text'] },
  number: { types: ['number'], props: [] },
  switch: { types: ['boolean'], props: ['visibility'] },
  image: { types: ['image'], props: ['link'] },
};

/** What people call what a value comes from. */
function useSourceName(link: ElementLink | undefined) {
  const variables = useLinkableVariables();
  const { props } = useComponentProps();

  function nameOf(from: ValueLink | PropLink) {
    if (isPropLink(from)) {
      return props.find(({ id }) => id === from.prop)?.name;
    }

    return variables
      .find(({ variable }) => variable.id === from.variable)
      ?.columns.find(({ key }) => key === from.column)?.name;
  }

  return link && (nameOf(link) ?? 'Missing value');
}

/**
 * One value of an element, which someone sets here or takes from data. The
 * button stays at the same place, so a row of them reads as one column.
 */
export function ElementValue({
  field,
  link,
  isDisabled,
  onChange,
  children,
}: {
  field: ElementField;
  link: ElementLink | undefined;
  isDisabled: boolean;
  onChange: (link: ElementLink | undefined) => void;
  /** What sets it here. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const name = useSourceName(link);
  const { types, props } = fitting[field.type];

  return (
    <div className='flex w-full min-w-0 items-center justify-end gap-1'>
      {link ? (
        <div className='flex h-8 min-w-0 flex-1 items-center rounded-md border bg-muted pl-2 text-xs'>
          <span className='min-w-0 flex-1 truncate'>{name}</span>
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label={`Unlink ${field.label}`}
            disabled={isDisabled}
            onClick={() => onChange(undefined)}
          >
            <X />
          </Button>
        </div>
      ) : (
        <div className='flex min-w-0 flex-1 justify-end'>{children}</div>
      )}
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            type='button'
            size='icon-xs'
            variant='ghost'
            aria-label={`Take ${field.label} from data`}
            disabled={isDisabled}
            className={cn(link && 'text-primary')}
          >
            <Braces />
          </Button>
        </PopoverTrigger>
        <PopoverContent align='end' className='w-56 gap-0 p-0 text-xs'>
          <PopoverTitle className='sr-only'>
            Take {field.label} from data
          </PopoverTitle>
          <VariableList
            props
            propKinds={props}
            types={types}
            onClose={() => setIsOpen(false)}
            onPick={(picked) => {
              setIsOpen(false);
              onChange(picked);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
