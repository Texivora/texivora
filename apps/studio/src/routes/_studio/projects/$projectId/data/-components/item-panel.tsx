import { useForm } from '@tanstack/react-form';
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  type CollectionField,
  type CollectionFields,
  collectionSlug,
  fieldValueSchema,
  type ItemValues,
  itemTitle,
} from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { dequal } from 'dequal';
import { Check, EyeOff, MoreHorizontal, Trash2, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { useBackendPart } from '../../../-hooks/backend-part';
import {
  useCanEditItems,
  useItemEnvironment,
} from '../../../-hooks/item-environment';
import {
  type CollectionItem,
  createItemMutationOptions,
  deleteItemMutationOptions,
  itemQueryOptions,
  itemStatus,
  itemStatusLabels,
  type ProjectCollection,
  publishItemMutationOptions,
  saveItemMutationOptions,
  unpublishItemMutationOptions,
} from '../../../-utils/collections';
import { storedDate } from '../-utils/dates';
import { FieldInput } from './field-input';
import { ItemPanelSkeleton } from './item-panel-skeleton';
import {
  ItemPanelBody,
  ItemPanelDescription,
  ItemPanelFooter,
  ItemPanelFrame,
  ItemPanelHeader,
  ItemPanelTitle,
} from './layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What an empty date says when creating or publishing can still fill it in. */
function autofillHint(
  field: CollectionField,
  item: CollectionItem | undefined,
  live: boolean,
) {
  if (field.type !== 'date') {
    return undefined;
  }

  if (field.autofill === 'created' && !item) {
    return 'Fills in when created';
  }

  const unpublished = !item || itemStatus(item) === 'draft';

  return field.autofill === 'published' && live && unpublished
    ? 'Fills in when published'
    : undefined;
}

const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

// Empty: the address follows the title until the item is published.
const itemAddress = collectionSlug.or(z.literal(''));

type ItemFormValues = { values: ItemValues; slug: string };

/**
 * What an item's form started from: the item as loaded, its revision and
 * its values.
 */
type ItemFormBase = {
  item: CollectionItem | undefined;
  revision: number | undefined;
  values: ItemFormValues;
};

/** The values an item's form starts from, or a new item's. */
function formBase(item: CollectionItem | undefined): ItemFormBase {
  return {
    item,
    revision: item?.revision,
    values: {
      values: item?.draft ?? item?.published ?? {},
      slug: item?.slug ?? '',
    },
  };
}

/** Whether a value typed in the form, or cleared, still fits its field. */
function fitsField(fields: CollectionFields, id: string, value: unknown) {
  const field = fields.find((candidate) => candidate.id === id);

  if (!field) {
    return false;
  }

  return (
    value === undefined || fieldValueSchema(field).safeParse(value).success
  );
}

/**
 * Moves what was typed in a form from the values it started from onto newer
 * ones: a field changed here keeps what was typed, unless the newer values
 * already hold it or it no longer fits the field, whose type may have
 * changed, and every other field takes the newer value.
 */
function rebaseTyped(
  fields: CollectionFields,
  typed: ItemFormValues,
  from: ItemFormValues,
  to: ItemFormValues,
) {
  const ids = new Set([
    ...Object.keys(typed.values),
    ...Object.keys(from.values),
  ]);
  const edited = [...ids].filter(
    (id) =>
      !dequal(typed.values[id], from.values[id]) &&
      !dequal(typed.values[id], to.values[id]) &&
      fitsField(fields, id, typed.values[id]),
  );
  const values: ItemValues = Object.fromEntries([
    ...Object.entries(to.values).filter(([id]) => !edited.includes(id)),
    ...edited.flatMap((id) => {
      const value = typed.values[id];

      return value === undefined ? [] : [[id, value] as const];
    }),
  ]);
  const slugEdited = typed.slug !== from.slug && typed.slug !== to.slug;

  return {
    edited: edited.length > 0 || slugEdited,
    values: { values, slug: slugEdited ? typed.slug : to.slug },
  };
}

/**
 * Names an item form's writes, so the last one's error outlives the form,
 * which opens again as the saved item after a new item is created.
 */
function itemWriteKey(collectionId: string) {
  return ['collection-item-write', collectionId];
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

/** An item's name in lists and its form: its first text field. */
export function itemName(collection: ProjectCollection, item: CollectionItem) {
  return (
    itemTitle(collection.fields, item.draft ?? item.published ?? {}) ||
    'Untitled'
  );
}

/**
 * The item named by the URL's `item`, or a new one while it is `new`, in a
 * form built from the collection's fields. It sits beside the table, which
 * stays in use while it is open.
 */
export function ItemPanel({ collection }: { collection: ProjectCollection }) {
  const { projectId } = projectRoute.useParams();
  const { item: itemId } = dataRoute.useSearch();
  const environment = useItemEnvironment();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const client = useQueryClient();
  const existing = itemId !== undefined && itemId !== 'new';
  const query = useQuery({
    ...itemQueryOptions(
      projectId,
      backend?.id ?? '',
      collection.id,
      environment,
      itemId ?? '',
    ),
    enabled: existing,
  });
  const item = query.data;

  function close() {
    // The next form opens without the last one's error.
    const writes = client.getMutationCache();

    for (const write of writes.findAll({
      mutationKey: itemWriteKey(collection.id),
    })) {
      writes.remove(write);
    }

    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({ ...previous, item: undefined }),
    });
  }

  if (itemId === undefined) {
    return null;
  }

  if (query.isError && !item) {
    return (
      <ItemPanelProblem onClose={close}>
        {errorMessage(query.error, 'This item could not be opened.')}
      </ItemPanelProblem>
    );
  }

  if (existing && !item) {
    return (
      <ItemPanelSkeleton collection={collection}>
        <ClosePanel onClose={close} />
      </ItemPanelSkeleton>
    );
  }

  return (
    <ItemForm
      key={item?.id ?? 'new'}
      collection={collection}
      item={item}
      onClose={close}
    />
  );
}

function ClosePanel({ onClose }: { onClose: () => void }) {
  return (
    <Button
      type='button'
      size='icon'
      variant='ghost'
      aria-label='Close item'
      className='-mr-2 ml-auto size-8 shrink-0 cursor-pointer'
      onClick={onClose}
    >
      <X className='size-4' />
    </Button>
  );
}

/** Shown in the panel when its item could not be opened. */
function ItemPanelProblem({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();

  return (
    <ItemPanelFrame aria-labelledby={titleId}>
      <ItemPanelHeader>
        <ItemPanelTitle id={titleId}>Item</ItemPanelTitle>
        <ClosePanel onClose={onClose} />
      </ItemPanelHeader>
      <div
        role='alert'
        className='flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground'
      >
        {children}
      </div>
    </ItemPanelFrame>
  );
}

function ItemForm({
  collection,
  item,
  onClose,
}: {
  collection: ProjectCollection;
  item: CollectionItem | undefined;
  onClose: () => void;
}) {
  const titleId = useId();
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const partId = backend?.id ?? '';
  const navigate = useNavigate();
  const client = useQueryClient();
  const environment = useItemEnvironment();
  const canEdit = useCanEditItems(environment);
  // Development items are never published.
  const live = environment === 'live';
  const mutationKey = itemWriteKey(collection.id);
  const create = useMutation({
    ...createItemMutationOptions(projectId),
    mutationKey,
  });
  const save = useMutation({
    ...saveItemMutationOptions(projectId),
    mutationKey,
  });
  const publish = useMutation({
    ...publishItemMutationOptions(projectId),
    mutationKey,
  });
  const writes = useMutationState({
    filters: { mutationKey },
    select: (write) => write.state,
  });
  const lastWrite = writes.at(-1);
  const scope = { projectId, partId, collectionId: collection.id };
  const [base, setBase] = useState(() => formBase(item));
  const form = useForm({
    defaultValues: base.values,
    onSubmit: async ({ value }) => {
      await saveValues(value);
    },
  });

  // A newer revision, from this form's save or an edit in the table, or
  // values converted by a change to the collection's fields, moves the form
  // onto them and keeps what was typed here, so saving neither drops that nor
  // writes over the other change. Query results keep their object while
  // their data is the same, so only a change moves the form.
  useEffect(() => {
    if (!item || item === base.item) {
      return;
    }

    const next = formBase(item);
    const typed = rebaseTyped(
      collection.fields,
      form.state.values,
      base.values,
      next.values,
    );
    setBase(next);
    form.reset(next.values);

    if (typed.edited) {
      form.setFieldValue('values', typed.values.values);
      form.setFieldValue('slug', typed.values.slug);
    }
  }, [item, base, form, collection.fields]);

  // Saves the form, returning the saved item; a new item opens once saved.
  async function saveValues(value: ItemFormValues) {
    // Sent only when chosen, so an unpublished item's address follows its title.
    const chosen = value.slug !== '' && value.slug !== item?.slug;
    const slug = chosen ? { slug: value.slug } : {};

    if (!item) {
      const created = await create.mutateAsync({
        data: {
          ...scope,
          environment,
          values: value.values,
          today: storedDate(new Date()),
          ...slug,
        },
      });
      // The panel opens the new item without loading it again.
      client.setQueryData(
        itemQueryOptions(
          projectId,
          partId,
          collection.id,
          environment,
          created.id,
        ).queryKey,
        created,
      );
      await navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, item: created.id }),
      });

      return created;
    }

    return save.mutateAsync({
      data: {
        ...scope,
        environment,
        itemId: item.id,
        // The revision the form's values were moved onto, not a newer one.
        expectedRevision: base.revision ?? item.revision,
        values: value.values,
        ...slug,
      },
    });
  }

  async function saveAndPublish() {
    const saved =
      !item || form.state.isDirty ? await saveValues(form.state.values) : item;
    await publish.mutateAsync({
      data: {
        ...scope,
        itemId: saved.id,
        expectedRevision: saved.revision,
        today: storedDate(new Date()),
      },
    });
  }

  const status = item ? itemStatus(item) : 'draft';

  return (
    <ItemPanelFrame
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        // Escape closes the panel unless a menu or picker inside used it.
        if (event.key === 'Escape' && !event.defaultPrevented) {
          onClose();
        }
      }}
    >
      <form
        className='flex min-h-0 flex-1 flex-col'
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit().catch(() => undefined);
        }}
      >
        <ItemPanelHeader>
          <div className='min-w-0 flex-1'>
            <ItemPanelTitle id={titleId}>
              {item
                ? itemName(collection, item)
                : `New ${collection.name} item`}
            </ItemPanelTitle>
            <ItemPanelDescription>
              {live && (
                <Badge
                  variant={status === 'published' ? 'default' : 'secondary'}
                >
                  {itemStatusLabels[status]}
                </Badge>
              )}
              {item && (
                <span className='min-w-0 truncate font-mono'>/{item.slug}</span>
              )}
            </ItemPanelDescription>
          </div>
          {canEdit && item && (
            <ItemActions collection={collection} item={item} />
          )}
          <ClosePanel onClose={onClose} />
        </ItemPanelHeader>
        <ItemPanelBody>
          <form.Field name='values'>
            {(valuesField) =>
              collection.fields.map((field) => (
                <Field key={field.id} className='gap-1'>
                  <FieldLabel htmlFor={`item-field-${field.id}`}>
                    {field.name}
                    {field.required && (
                      <span className='text-muted-foreground'> (required)</span>
                    )}
                  </FieldLabel>
                  <FieldInput
                    id={`item-field-${field.id}`}
                    field={field}
                    value={valuesField.state.value[field.id]}
                    disabled={!canEdit}
                    dateHint={autofillHint(field, item, live)}
                    onChange={(next) => {
                      const { [field.id]: _previous, ...rest } =
                        valuesField.state.value;
                      valuesField.handleChange(
                        next === undefined
                          ? rest
                          : { ...rest, [field.id]: next },
                      );
                    }}
                  />
                </Field>
              ))
            }
          </form.Field>
          {canEdit && (
            <form.Field name='slug' validators={{ onSubmit: itemAddress }}>
              {(field) => (
                <Field className='gap-1'>
                  <FieldLabel htmlFor='item-slug'>Address</FieldLabel>
                  <Input
                    id='item-slug'
                    value={field.state.value}
                    placeholder='From the title'
                    maxLength={64}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldDescription>
                    {live
                      ? 'Follows the title until the item is published.'
                      : 'Follows the title unless you choose one.'}
                  </FieldDescription>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
          )}
          {lastWrite?.status === 'error' && (
            <p role='alert' className='text-sm text-destructive'>
              {errorMessage(lastWrite.error, 'Unable to save this item.')}
            </p>
          )}
        </ItemPanelBody>
        {canEdit && (
          <ItemPanelFooter>
            <form.Subscribe
              selector={(state) => [state.isSubmitting, state.isDirty] as const}
            >
              {([submitting, dirty]) => (
                <>
                  <Button
                    type='submit'
                    variant='outline'
                    className='cursor-pointer'
                    disabled={submitting || (item !== undefined && !dirty)}
                  >
                    Save
                  </Button>
                  {live && (
                    <Button
                      type='button'
                      className='cursor-pointer'
                      disabled={
                        submitting ||
                        publish.isPending ||
                        (status === 'published' && !dirty)
                      }
                      onClick={() =>
                        void saveAndPublish().catch(() => undefined)
                      }
                    >
                      {dirty || !item ? 'Save and publish' : 'Publish'}
                    </Button>
                  )}
                </>
              )}
            </form.Subscribe>
          </ItemPanelFooter>
        )}
      </form>
    </ItemPanelFrame>
  );
}

/**
 * The open item's other actions, beside its close button: unpublishing it,
 * and deleting it, which asks again in the menu itself before it does.
 */
function ItemActions({
  collection,
  item,
}: {
  collection: ProjectCollection;
  item: CollectionItem;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  // Their errors show in the form, as its own writes' do.
  const mutationKey = itemWriteKey(collection.id);
  const scope = {
    projectId,
    partId: backend?.id ?? '',
    collectionId: collection.id,
    itemId: item.id,
  };
  const unpublish = useMutation({
    ...unpublishItemMutationOptions(projectId),
    mutationKey,
  });
  const deletion = useMutation({
    ...deleteItemMutationOptions(projectId),
    mutationKey,
    onSuccess: () =>
      navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, item: undefined }),
      }),
  });

  return (
    <DropdownMenu onOpenChange={() => setConfirming(false)}>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          size='icon'
          variant='ghost'
          aria-label='Item actions'
          className='size-8 shrink-0 cursor-pointer'
        >
          <MoreHorizontal className='size-4' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        {item.published && (
          <>
            <DropdownMenuItem
              className='cursor-pointer'
              disabled={unpublish.isPending}
              onSelect={() => unpublish.mutate({ data: scope })}
            >
              <EyeOff />
              Unpublish
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem
          variant='destructive'
          className='cursor-pointer'
          disabled={deletion.isPending}
          onSelect={(event) => {
            if (!confirming) {
              // The menu stays open for the second, confirming choice.
              event.preventDefault();
              setConfirming(true);

              return;
            }

            deletion.mutate({
              data: {
                ...scope,
                environment: item.environment,
                expectedRevision: item.revision,
              },
            });
          }}
        >
          {confirming ? <Check /> : <Trash2 />}
          {confirming ? 'Delete item' : 'Delete'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
