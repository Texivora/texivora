import { useDebouncer } from '@tanstack/react-pacer';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  type CollectionField,
  type CollectionFields,
  type CollectionFieldType,
  filterTakesValue,
  type ItemFilter,
  type ItemFilterOperator,
  itemFilterOperators,
  maximumItemFilters,
} from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { ListFilter, Plus, X } from 'lucide-react';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';
import type { ProjectCollection } from '../../../-utils/collections';
import { dateLabel } from '../-utils/dates';
import { DateInput } from './date-input';

const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

type FilterPanel = { open: boolean; setOpen: (open: boolean) => void };

const FilterPanelContext = createContext<FilterPanel | null>(null);

const operatorWords: Record<ItemFilterOperator, string> = {
  contains: 'contains',
  is: 'is',
  isNot: 'is not',
  less: 'is less than',
  greater: 'is more than',
  empty: 'is empty',
  notEmpty: 'is not empty',
};

function operatorLabel(
  operator: ItemFilterOperator,
  type: CollectionFieldType,
) {
  if (type === 'date' && operator === 'less') {
    return 'is before';
  }

  if (type === 'date' && operator === 'greater') {
    return 'is after';
  }

  return operatorWords[operator];
}

/** Whether the filter panel is open, so a column's menu can open it. */
export function ItemFiltersProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useMemo(() => ({ open, setOpen }), [open]);

  return <FilterPanelContext value={panel}>{children}</FilterPanelContext>;
}

export function useFilterPanel() {
  const panel = use(FilterPanelContext);

  if (!panel) {
    throw new Error('useFilterPanel must be used inside ItemFiltersProvider.');
  }

  return panel;
}

/**
 * A new filter on a field: its first comparison and, where that needs one,
 * a value to start from.
 */
export function newFilter(field: CollectionField): ItemFilter {
  const [operator = 'notEmpty'] = itemFilterOperators[field.type];

  if (field.type === 'boolean') {
    return { field: field.id, operator, value: 'true' };
  }

  if (field.type === 'choice') {
    return { field: field.id, operator, value: field.options[0] };
  }

  return { field: field.id, operator };
}

/**
 * The URL's filters on fields the collection still has, and changes to
 * them, which go back to the first page. A change adds a history entry, so
 * Back undoes it; a typed value replaces the entry, so Back skips keystrokes.
 */
export function useItemFilters(fields: CollectionFields) {
  const { filters } = dataRoute.useSearch();
  const navigate = useNavigate();

  function known(list: ItemFilter[] | undefined) {
    return (list ?? []).filter((filter) =>
      fields.some((field) => field.id === filter.field),
    );
  }

  // The URL's filters as they are when it runs, so that changes made before
  // the list draws again build on each other.
  function change(update: (current: ItemFilter[]) => ItemFilter[]) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => {
        const next = update(known(previous.filters));

        return {
          ...previous,
          filters: next.length > 0 ? next : undefined,
          page: undefined,
        };
      },
    });
  }

  /** Removes a filter by what it is: its place may have changed by then. */
  function remove(filter: ItemFilter) {
    change((current) => {
      const index = current.findIndex(
        (item) =>
          item.field === filter.field &&
          item.operator === filter.operator &&
          item.value === filter.value,
      );

      return current.filter((_, at) => at !== index);
    });
  }

  /**
   * Types the value of the filter at `index`. It reads the filters from the
   * URL as they are when it runs, since a value can arrive after the panel
   * that typed it has closed.
   */
  function type(index: number, value: string | undefined) {
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous) => {
        const next = known(previous.filters).map((filter, at) =>
          at === index ? { ...filter, value } : filter,
        );

        return {
          ...previous,
          filters: next.length > 0 ? next : undefined,
          page: undefined,
        };
      },
    });
  }

  return { filters: known(filters), change, remove, type };
}

/** A filter in words, such as `Title contains “an”`. */
function describeFilter(field: CollectionField, filter: ItemFilter) {
  const words = `${field.name} ${operatorLabel(filter.operator, field.type)}`;

  if (!filterTakesValue(filter.operator)) {
    return words;
  }

  if (filter.value === undefined) {
    return `${words} …`;
  }

  if (field.type === 'boolean') {
    return `${words} ${filter.value === 'true' ? 'Yes' : 'No'}`;
  }

  if (['text', 'long-text', 'formatted'].includes(field.type)) {
    return `${words} “${filter.value}”`;
  }

  if (field.type === 'date' && filter.value) {
    return `${words} ${dateLabel(filter.value)}`;
  }

  return `${words} ${filter.value}`;
}

function inputType(type: CollectionFieldType) {
  return type === 'number' ? 'number' : 'text';
}

/**
 * A typed value, sent once typing pauses, or at once when the panel closes
 * first. The URL wins when it changes from elsewhere, such as the filter
 * before this one being removed.
 */
function TypedValue({
  type,
  value,
  label,
  onType,
}: {
  type: CollectionFieldType;
  value: string | undefined;
  label: string;
  onType: (value: string | undefined) => void;
}) {
  const [draft, setDraft] = useState({ source: value, text: value ?? '' });
  const text =
    draft.source === value || (value ?? '') === draft.text
      ? draft.text
      : (value ?? '');
  const sender = useDebouncer(
    (next: string) => onType(next === '' ? undefined : next),
    { wait: 300, onUnmount: (debouncer) => debouncer.flush() },
  );

  return (
    <Input
      type={inputType(type)}
      aria-label={label}
      placeholder='Value'
      className='h-8 w-40'
      maxLength={200}
      value={text}
      onChange={(event) => {
        setDraft({ source: value, text: event.target.value });
        sender.maybeExecute(event.target.value);
      }}
    />
  );
}

/** What a filter compares with: chosen for yes-or-no and choice fields. */
function FilterValue({
  field,
  filter,
  label,
  onChange,
  onType,
}: {
  field: CollectionField;
  filter: ItemFilter;
  label: string;
  onChange: (value: string | undefined) => void;
  onType: (value: string | undefined) => void;
}) {
  if (field.type === 'boolean' || field.type === 'choice') {
    const options =
      field.type === 'boolean'
        ? [
            { value: 'true', label: 'Yes' },
            { value: 'false', label: 'No' },
          ]
        : field.options.map((option) => ({ value: option, label: option }));

    return (
      <Select value={filter.value ?? ''} onValueChange={onChange}>
        <SelectTrigger size='sm' aria-label={label} className='w-40'>
          <SelectValue placeholder='Choose' />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (field.type === 'date') {
    return (
      <DateInput
        name={field.name}
        aria-label={label}
        value={filter.value}
        size='sm'
        className='w-40'
        onChange={onChange}
      />
    );
  }

  return (
    <TypedValue
      key={`${filter.field}:${filter.operator}`}
      type={field.type}
      value={filter.value}
      label={label}
      onType={onType}
    />
  );
}

/** One condition: a field, how it compares, and with what. */
function FilterRow({
  fields,
  filter,
  number,
  onChange,
  onType,
  onRemove,
}: {
  fields: CollectionFields;
  filter: ItemFilter;
  number: number;
  onChange: (filter: ItemFilter) => void;
  onType: (value: string | undefined) => void;
  onRemove: () => void;
}) {
  const field = fields.find((candidate) => candidate.id === filter.field);

  if (!field) {
    return null;
  }

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <Select
        value={filter.field}
        onValueChange={(id) => {
          const next = fields.find((candidate) => candidate.id === id);

          if (next) {
            onChange(newFilter(next));
          }
        }}
      >
        <SelectTrigger
          size='sm'
          aria-label={`Field of filter ${number}`}
          className='w-36'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {fields.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id}>
              {candidate.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filter.operator}
        onValueChange={(value) => {
          const operator = itemFilterOperators[field.type].find(
            (candidate) => candidate === value,
          );

          if (operator) {
            onChange({
              ...filter,
              operator,
              value: filterTakesValue(operator) ? filter.value : undefined,
            });
          }
        }}
      >
        <SelectTrigger
          size='sm'
          aria-label={`Comparison of filter ${number}`}
          className='w-36'
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {itemFilterOperators[field.type].map((operator) => (
            <SelectItem key={operator} value={operator}>
              {operatorLabel(operator, field.type)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {filterTakesValue(filter.operator) && (
        <FilterValue
          field={field}
          filter={filter}
          label={`Value of filter ${number}`}
          onChange={(value) => onChange({ ...filter, value })}
          onType={onType}
        />
      )}
      <Button
        size='icon-xs'
        variant='ghost'
        className='cursor-pointer'
        aria-label={`Remove filter ${number}`}
        onClick={onRemove}
      >
        <X />
      </Button>
    </div>
  );
}

/**
 * The Filter button and its panel of conditions, all of which an item
 * meets to be shown.
 */
export function ItemFilterButton({
  collection,
}: {
  collection: ProjectCollection;
}) {
  const { filters, change, remove, type } = useItemFilters(collection.fields);
  const panel = useFilterPanel();
  const [first] = collection.fields;

  return (
    <Popover open={panel.open} onOpenChange={panel.setOpen}>
      <PopoverTrigger asChild>
        <Button size='sm' variant='outline' className='cursor-pointer'>
          <ListFilter className='size-4' />
          Filter
          {filters.length > 0 && (
            <Badge variant='secondary' className='h-5 px-1.5'>
              {filters.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        aria-label='Filters'
        className='flex w-auto max-w-[min(40rem,90vw)] min-w-80 flex-col gap-2'
      >
        {filters.length === 0 && (
          <p className='text-sm text-muted-foreground'>
            No filters. Add one to show only the items that match.
          </p>
        )}
        {filters.map((filter, index) => (
          <FilterRow
            // biome-ignore lint/suspicious/noArrayIndexKey: filters have no IDs
            key={index}
            fields={collection.fields}
            filter={filter}
            number={index + 1}
            onChange={(next) =>
              change((current) =>
                current.map((old, at) => (at === index ? next : old)),
              )
            }
            onType={(value) => type(index, value)}
            onRemove={() => remove(filter)}
          />
        ))}
        <div className='flex items-center gap-2'>
          <Button
            size='sm'
            variant='ghost'
            className='cursor-pointer'
            disabled={!first || filters.length >= maximumItemFilters}
            onClick={() => {
              if (first) {
                change((current) => [...current, newFilter(first)]);
              }
            }}
          >
            <Plus className='size-4' />
            Add filter
          </Button>
          {filters.length > 0 && (
            <Button
              size='sm'
              variant='ghost'
              className='ml-auto cursor-pointer'
              onClick={() => change(() => [])}
            >
              Clear filters
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Each filter in words, opening the panel or removing it. */
export function ItemFilterChips({
  collection,
}: {
  collection: ProjectCollection;
}) {
  const { filters, remove } = useItemFilters(collection.fields);
  const panel = useFilterPanel();

  return filters.map((filter, index) => {
    const field = collection.fields.find(
      (candidate) => candidate.id === filter.field,
    );

    if (!field) {
      return null;
    }

    const words = describeFilter(field, filter);

    return (
      <div
        // biome-ignore lint/suspicious/noArrayIndexKey: filters have no IDs
        key={index}
        className='flex items-center rounded-md bg-secondary text-secondary-foreground'
      >
        <Button
          size='xs'
          variant='ghost'
          className='cursor-pointer font-normal'
          onClick={() => panel.setOpen(true)}
        >
          {words}
        </Button>
        <Button
          size='icon-xs'
          variant='ghost'
          className='cursor-pointer'
          aria-label={`Remove filter: ${words}`}
          onClick={() => remove(filter)}
        >
          <X />
        </Button>
      </div>
    );
  });
}
