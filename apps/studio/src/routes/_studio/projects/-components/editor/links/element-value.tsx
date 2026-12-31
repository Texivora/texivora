import type { ElementField } from '@texivora/editor-plugin/elements';
import { findSource } from '@texivora/editor-plugin/sources';
import { type ElementData, isValueSource, valueSource } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { CommandGroup, CommandItem } from '@texivora/ui/components/command';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { Blocks, Braces, X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useQueryDock } from '../../../-hooks/query-dock';
import { useValueSources } from '../../../-hooks/value-sources';
import { useInspector } from '../inspector-context';
import { fitting, useValueName } from './element-fields';
import { VariableList } from './variable-list';

/** What a plugin or data gives, by its name, which opens what sets it up. */
function LinkedChip({
  label,
  name,
  isDisabled,
  onOpen,
  onUnlink,
}: {
  label: string;
  name: string;
  isDisabled: boolean;
  /** Nothing for a field or a prop, which has nothing to set up. */
  onOpen: (() => void) | undefined;
  onUnlink: () => void;
}) {
  return (
    <div className='flex h-8 min-w-0 flex-1 items-center rounded-md border bg-muted text-xs'>
      {onOpen ? (
        <Button
          type='button'
          size='sm'
          variant='ghost'
          aria-label={`Change ${name} of ${label}`}
          disabled={isDisabled}
          className='min-w-0 flex-1 justify-start px-2 text-xs font-normal'
          onClick={onOpen}
        >
          <span className='truncate'>{name}</span>
        </Button>
      ) : (
        <span className='min-w-0 flex-1 truncate pl-2'>{name}</span>
      )}
      <Button
        type='button'
        size='icon-xs'
        variant='ghost'
        aria-label={`Unlink ${label}`}
        disabled={isDisabled}
        onClick={onUnlink}
      >
        <X />
      </Button>
    </div>
  );
}

/**
 * One value of an element, which someone sets here or takes from data. The
 * button stays at the same place, so a row of them reads as one column. What
 * plugins give is set up in the dock below the page.
 */
export function ElementValue({
  field,
  link,
  isDisabled,
  onChange,
  children,
}: {
  field: ElementField;
  link: ElementData | undefined;
  isDisabled: boolean;
  onChange: (link: ElementData | undefined) => void;
  /** What sets it here. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { node } = useInspector();
  const dock = useQueryDock();
  const sources = useValueSources();
  const valueName = useValueName();
  const { types, props } = fitting[field.type];
  const own =
    link && isValueSource(link) ? findSource(sources, link) : undefined;

  function openSource(id: string) {
    dock.openValue({ element: node.id, field: field.name, source: id });
  }

  /** Has one as soon as it is chosen, if it can start with what showed. */
  function chooseSource({ id, source, start }: (typeof sources)[number]) {
    const started = own?.id !== id && link && start?.(link);

    if (started) {
      onChange(valueSource.parse({ source, ...started }));
    }

    openSource(id);
  }

  function choose(picked: ElementData | undefined) {
    onChange(picked);

    if (dock.value?.element === node.id && dock.value.field === field.name) {
      dock.close();
    }
  }

  return (
    <div className='flex w-full min-w-0 items-center justify-end gap-1'>
      {link ? (
        <LinkedChip
          label={field.label}
          name={valueName(link)}
          isDisabled={isDisabled}
          onOpen={own ? () => openSource(own.id) : undefined}
          onUnlink={() => choose(undefined)}
        />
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
              choose(picked);
            }}
          >
            {sources.length > 0 && (
              <CommandGroup heading='From plugins'>
                {sources.map((offer) => (
                  <CommandItem
                    key={offer.id}
                    value={`From plugins ${offer.label} ${offer.id}`}
                    onSelect={() => {
                      setIsOpen(false);
                      chooseSource(offer);
                    }}
                  >
                    <Blocks />
                    {offer.label}…
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </VariableList>
        </PopoverContent>
      </Popover>
    </div>
  );
}
