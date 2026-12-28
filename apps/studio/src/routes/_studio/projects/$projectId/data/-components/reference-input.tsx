import { useDebouncedValue } from '@tanstack/react-pacer';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField, CollectionFields } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@texivora/ui/components/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { ChevronsUpDown, X } from 'lucide-react';
import { useState } from 'react';
import { useBackendPart } from '../../../-hooks/backend-part';
import { useCollections } from '../../../-hooks/collections';
import { useItemEnvironment } from '../../../-hooks/item-environment';
import {
  type CollectionItem,
  itemLabel,
  itemQueryOptions,
  itemsQueryOptions,
} from '../../../-utils/collections';
import { offeredItems } from '../-utils/reference-search';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** How many items the picker lists for a search. */
const listedItems = 20;

type ReferenceField = Extract<CollectionField, { type: 'reference' }>;

/**
 * The name of the item a reference points at: its title once loaded, and
 * Missing item once it is gone.
 */
function chosenLabel(
  fields: CollectionFields | undefined,
  chosen: UseQueryResult<CollectionItem>,
) {
  if (chosen.isError) {
    return 'Missing item';
  }

  if (!chosen.data || !fields) {
    return <Skeleton className='h-4 w-32' />;
  }

  return itemLabel(fields, chosen.data);
}

/**
 * An item of the field's collection, in the same data as the item being
 * edited, found by searching the collection.
 */
export function ReferenceInput({
  id,
  field,
  value,
  disabled,
  onChange,
}: {
  id: string;
  field: ReferenceField;
  value: string | undefined;
  disabled: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const environment = useItemEnvironment();
  const target = useCollections().find(
    (collection) => collection.id === field.collectionId,
  );
  const chosen = useQuery({
    ...itemQueryOptions(
      projectId,
      backend?.id ?? '',
      field.collectionId,
      environment,
      value ?? '',
    ),
    enabled: value !== undefined,
    retry: false,
  });
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [search] = useDebouncedValue(typed.trim(), { wait: 250 });
  const results = useQuery({
    ...itemsQueryOptions(
      projectId,
      backend?.id ?? '',
      field.collectionId,
      environment,
      {
        search: search || undefined,
        page: 1,
        pageSize: listedItems,
      },
    ),
    enabled: open && target !== undefined,
  });
  const items = offeredItems(typed, search, results);
  const searching =
    items.length === 0 && (results.isFetching || typed.trim() !== search);

  return (
    <div className='flex items-center gap-2'>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type='button'
            variant='outline'
            role='combobox'
            aria-expanded={open}
            className='min-w-0 flex-1 cursor-pointer justify-between font-normal'
            disabled={disabled || !target}
          >
            <span className='truncate'>
              {value === undefined
                ? `Choose from ${target?.name ?? '…'}`
                : chosenLabel(target?.fields, chosen)}
            </span>
            <ChevronsUpDown className='opacity-50' />
          </Button>
        </PopoverTrigger>
        <PopoverContent align='start' className='w-72 p-0'>
          <Command shouldFilter={false}>
            <CommandInput
              aria-label={`Search ${target?.name ?? 'items'}`}
              placeholder={`Search ${target?.name ?? 'items'}`}
              value={typed}
              onValueChange={setTyped}
            />
            <CommandList>
              <CommandEmpty>
                {searching ? 'Searching…' : 'No matching items.'}
              </CommandEmpty>
              {target &&
                items.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => {
                      setOpen(false);
                      onChange(item.id);
                    }}
                  >
                    <span className='truncate'>
                      {itemLabel(target.fields, item)}
                    </span>
                  </CommandItem>
                ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value !== undefined && !disabled && (
        <Button
          type='button'
          size='icon'
          variant='ghost'
          aria-label={`Clear ${field.name}`}
          className='cursor-pointer'
          onClick={() => onChange(undefined)}
        >
          <X />
        </Button>
      )}
    </div>
  );
}
