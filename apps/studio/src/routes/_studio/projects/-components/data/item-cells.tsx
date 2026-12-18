import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField, ItemValue, PageAction } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Calendar } from '@texivora/ui/components/calendar';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTitle,
} from '@texivora/ui/components/popover';
import { Textarea } from '@texivora/ui/components/textarea';
import { cn } from '@texivora/ui/lib/utils';
import { Check, ExternalLink, Minus } from 'lucide-react';
import {
  type ComponentProps,
  createContext,
  type KeyboardEvent,
  use,
  useState,
} from 'react';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import { useCanEditItems } from '../../-hooks/item-environment';
import { assetUrl } from '../../-utils/asset-files';
import {
  type CollectionItem,
  saveItemMutationOptions,
} from '../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const numberFormat = new Intl.NumberFormat();

type CellProps = { field: CollectionField; item: CollectionItem };

/**
 * The titles of the items the shown page's reference fields point at, by
 * ID, as the server lists them with the page.
 */
export const ReferencedTitles = createContext<Record<string, string>>({});

/** The values a person sees: drafts for those who edit, else what is live. */
export function shownValues(item: CollectionItem) {
  return item.draft ?? item.published ?? {};
}

/** A cell's content, padded to fill it so the whole cell takes a double-click. */
export function CellContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-9 max-w-72 items-center truncate px-2 py-1.5',
        className,
      )}
      {...props}
    />
  );
}

function linkLabel(value: PageAction) {
  if (value.type === 'openUrl') {
    return value.url;
  }

  if (value.type === 'email') {
    return value.address;
  }

  return 'A page';
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
}

/** A calendar date, `2026-12-15`, as a local date and back. */
function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);

  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function formatDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Saves one field of an item's draft. While the save is on its way, the cell
 * shows the value being saved.
 */
function useSaveValue({ field, item }: CellProps) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const mutation = useMutation({
    ...saveItemMutationOptions(projectId),
    onError: (error) =>
      notify.error(`${field.name} was not saved`, errorMessage(error)),
  });
  const current = shownValues(item)[field.id];

  function save(next: ItemValue | undefined) {
    if (next === current) {
      return;
    }

    const { [field.id]: _previous, ...others } = shownValues(item);
    mutation.mutate({
      data: {
        projectId,
        partId: backend?.id ?? '',
        collectionId: item.collectionId,
        environment: item.environment,
        itemId: item.id,
        expectedRevision: item.revision,
        values: next === undefined ? others : { ...others, [field.id]: next },
      },
    });
  }

  const pending = mutation.isPending
    ? mutation.variables.data.values[field.id]
    : current;

  return { value: pending, save, saving: mutation.isPending };
}

/** Text and numbers, edited in place after a double-click. */
function EditableTextCell(props: CellProps) {
  const { field } = props;
  const { value, save, saving } = useSaveValue(props);
  const [editing, setEditing] = useState(false);
  const shown =
    typeof value === 'string' || typeof value === 'number' ? value : '';

  function commit(text: string) {
    setEditing(false);

    if (text.trim() === '') {
      save(undefined);

      return;
    }

    if (field.type === 'number') {
      const number = Number(text);

      if (Number.isNaN(number)) {
        notify.error(`${field.name} must be a number`);

        return;
      }

      save(number);

      return;
    }

    save(text);
  }

  function handleKey(
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setEditing(false);

      return;
    }

    // Long text takes new lines; Ctrl or ⌘ with Enter saves it.
    const saves =
      field.type === 'long-text'
        ? event.key === 'Enter' && (event.metaKey || event.ctrlKey)
        : event.key === 'Enter';

    if (saves) {
      event.preventDefault();
      commit(event.currentTarget.value);
    }
  }

  if (editing && field.type === 'long-text') {
    return (
      <Textarea
        autoFocus
        aria-label={field.name}
        defaultValue={String(shown)}
        onKeyDown={handleKey}
        onBlur={(event) => commit(event.currentTarget.value)}
        className='absolute inset-x-0 top-0 z-10 min-h-24 rounded-none bg-background shadow-md'
      />
    );
  }

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label={field.name}
        defaultValue={String(shown)}
        onKeyDown={handleKey}
        onBlur={(event) => commit(event.currentTarget.value)}
        type={field.type === 'number' ? 'number' : 'text'}
        className='absolute inset-0 z-10 h-full rounded-none bg-background'
      />
    );
  }

  return (
    <CellContent
      title='Double-click to edit'
      className={cn('cursor-text', saving && 'opacity-60')}
      onDoubleClick={() => setEditing(true)}
    >
      {typeof shown === 'number' ? numberFormat.format(shown) : shown}
    </CellContent>
  );
}

/** A date, picked from a calendar after a double-click. */
function DateCell(props: CellProps) {
  const { field } = props;
  const { value, save, saving } = useSaveValue(props);
  const [open, setOpen] = useState(false);
  const date = typeof value === 'string' ? parseDate(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <CellContent
          title='Double-click to pick a date'
          className={cn('cursor-pointer', saving && 'opacity-60')}
          onDoubleClick={() => setOpen(true)}
        >
          {date ? dateFormat.format(date) : ''}
        </CellContent>
      </PopoverAnchor>
      <PopoverContent align='start' className='w-auto gap-2 p-0'>
        <PopoverTitle className='sr-only'>{field.name}</PopoverTitle>
        <Calendar
          mode='single'
          selected={date}
          {...(date ? { defaultMonth: date } : {})}
          onSelect={(next) => {
            setOpen(false);
            save(next ? formatDate(next) : undefined);
          }}
        />
        {date && !field.required && (
          <Button
            size='sm'
            variant='ghost'
            className='mx-3 mb-3'
            onClick={() => {
              setOpen(false);
              save(undefined);
            }}
          >
            Clear
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** A small picture, loaded once it scrolls into view, larger on hover. */
function ImageCell({ value }: { value: ItemValue | undefined }) {
  const { projectId } = projectRoute.useParams();

  if (typeof value !== 'string') {
    return <CellContent />;
  }

  const source = assetUrl(projectId, value);

  return (
    <CellContent>
      <HoverCard openDelay={150} closeDelay={50}>
        <HoverCardTrigger asChild>
          <img
            src={source}
            alt=''
            loading='lazy'
            decoding='async'
            className='size-7 shrink-0 rounded border bg-muted object-cover'
          />
        </HoverCardTrigger>
        <HoverCardContent side='right' className='w-auto p-1.5'>
          <img
            src={source}
            alt=''
            loading='lazy'
            decoding='async'
            className='max-h-56 max-w-64 rounded object-contain'
          />
        </HoverCardContent>
      </HoverCard>
    </CellContent>
  );
}

/** The title of the item a reference points at, changed in the item's form. */
function ReferenceCell({ value }: { value: ItemValue | undefined }) {
  const titles = use(ReferencedTitles);

  if (typeof value !== 'string') {
    return <CellContent />;
  }

  const title = titles[value];

  // Deleted, or for viewers not published.
  if (title === undefined) {
    return (
      <CellContent className='text-muted-foreground italic'>
        Missing item
      </CellContent>
    );
  }

  return <CellContent>{title}</CellContent>;
}

/** A value that is read here and changed in the item's form. */
function ReadOnlyCell({
  field,
  value,
}: {
  field: CollectionField;
  value: ItemValue | undefined;
}) {
  if (value === undefined) {
    return <CellContent />;
  }

  if (typeof value === 'boolean') {
    return (
      <CellContent aria-label={value ? 'Yes' : 'No'}>
        {value ? (
          <Check className='size-4' />
        ) : (
          <Minus className='size-4 text-muted-foreground' />
        )}
      </CellContent>
    );
  }

  if (typeof value === 'object') {
    return (
      <CellContent className='gap-1 text-muted-foreground'>
        <ExternalLink className='size-3.5 shrink-0' />
        <span className='truncate'>{linkLabel(value)}</span>
      </CellContent>
    );
  }

  if (field.type === 'date' && typeof value === 'string') {
    return <CellContent>{dateFormat.format(parseDate(value))}</CellContent>;
  }

  return <CellContent>{String(value)}</CellContent>;
}

/** One field of an item; text and dates can be changed in place. */
export function FieldCell(props: CellProps) {
  const { field, item } = props;
  const canEdit = useCanEditItems(item.environment);
  const value = shownValues(item)[field.id];

  if (field.type === 'image') {
    return <ImageCell value={value} />;
  }

  if (field.type === 'reference') {
    return <ReferenceCell value={value} />;
  }

  if (!canEdit) {
    return <ReadOnlyCell field={field} value={value} />;
  }

  if (
    field.type === 'text' ||
    field.type === 'long-text' ||
    field.type === 'number'
  ) {
    return <EditableTextCell {...props} />;
  }

  if (field.type === 'date') {
    return <DateCell {...props} />;
  }

  return <ReadOnlyCell field={field} value={value} />;
}
