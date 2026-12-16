import { useForm } from '@tanstack/react-form';
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { collectionSlug, type ItemValues, itemTitle } from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { dequal } from 'dequal';
import { Check, Trash2, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { useBackendPart } from '../../-hooks/backend-part';
import { useProjectPermission } from '../../-hooks/project-access';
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
} from '../../-utils/collections';
import { FieldInput } from './field-input';
import {
  ItemPanelBody,
  ItemPanelDescription,
  ItemPanelFooter,
  ItemPanelFrame,
  ItemPanelHeader,
  ItemPanelTitle,
} from './layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

// Empty: the address follows the title until the item is published.
const itemAddress = collectionSlug.or(z.literal(''));

type ItemFormValues = { values: ItemValues; slug: string };

/** What an item's form started from, and the revision it belongs to. */
type ItemFormBase = { revision: number | undefined; values: ItemFormValues };

/** The values an item's form starts from, or a new item's. */
function formBase(item: CollectionItem | undefined): ItemFormBase {
  return {
    revision: item?.revision,
    values: {
      values: item?.draft ?? item?.published ?? {},
      slug: item?.slug ?? '',
    },
  };
}

/**
 * Moves what was typed in a form from the values it started from onto newer
 * ones: a field changed here keeps what was typed, unless the newer values
 * already hold it, and every other field takes the newer value.
 */
function rebaseTyped(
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
      !dequal(typed.values[id], to.values[id]),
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
  const backend = useBackendPart();
  const navigate = useNavigate();
  const client = useQueryClient();
  const existing = itemId !== undefined && itemId !== 'new';
  const query = useQuery({
    ...itemQueryOptions(
      projectId,
      backend?.id ?? '',
      collection.id,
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

  if (existing && !item) {
    return (
      <ItemPanelStatus onClose={close}>
        {query.isError ? (
          errorMessage(query.error, 'This item could not be opened.')
        ) : (
          <Spinner />
        )}
      </ItemPanelStatus>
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
      className='-mt-1 -mr-2 ml-auto size-8 shrink-0'
      onClick={onClose}
    >
      <X className='size-4' />
    </Button>
  );
}

/** Shown in the panel while its item loads, or why it could not. */
function ItemPanelStatus({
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
        role='status'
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
  const canEdit = useProjectPermission('content');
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
  const unpublish = useMutation({
    ...unpublishItemMutationOptions(projectId),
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

  // A newer revision, from this form's save or an edit in the table, moves
  // the form onto it and keeps what was typed here, so saving neither drops
  // that nor writes over the other change.
  useEffect(() => {
    if (!item || item.revision === base.revision) {
      return;
    }

    const next = formBase(item);
    const typed = rebaseTyped(form.state.values, base.values, next.values);
    setBase(next);
    form.reset(next.values);

    if (typed.edited) {
      form.setFieldValue('values', typed.values.values);
      form.setFieldValue('slug', typed.values.slug);
    }
  }, [item, base, form]);

  // Saves the form, returning the saved item; a new item opens once saved.
  async function saveValues(value: ItemFormValues) {
    // Sent only when chosen, so an unpublished item's address follows its title.
    const chosen = value.slug !== '' && value.slug !== item?.slug;
    const slug = chosen ? { slug: value.slug } : {};

    if (!item) {
      const created = await create.mutateAsync({
        data: { ...scope, values: value.values, ...slug },
      });
      // The panel opens the new item without loading it again.
      client.setQueryData(
        itemQueryOptions(projectId, partId, collection.id, created.id).queryKey,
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
      data: { ...scope, itemId: saved.id, expectedRevision: saved.revision },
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
          <div className='min-w-0'>
            <ItemPanelTitle id={titleId}>
              {item
                ? itemName(collection, item)
                : `New ${collection.name} item`}
            </ItemPanelTitle>
            <ItemPanelDescription>
              <Badge variant={status === 'published' ? 'default' : 'secondary'}>
                {itemStatusLabels[status]}
              </Badge>
              {item && (
                <span className='truncate font-mono text-xs'>/{item.slug}</span>
              )}
            </ItemPanelDescription>
          </div>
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
                    Follows the title until the item is published.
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
            {item && <ItemDeletion collection={collection} item={item} />}
            <div className='ml-auto flex gap-2'>
              {item?.published && (
                <Button
                  type='button'
                  variant='ghost'
                  className='cursor-pointer'
                  disabled={unpublish.isPending}
                  onClick={() =>
                    unpublish.mutate({ data: { ...scope, itemId: item.id } })
                  }
                >
                  Unpublish
                </Button>
              )}
              <form.Subscribe
                selector={(state) =>
                  [state.isSubmitting, state.isDirty] as const
                }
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
                  </>
                )}
              </form.Subscribe>
            </div>
          </ItemPanelFooter>
        )}
      </form>
    </ItemPanelFrame>
  );
}

/** Deletes an item on a second click, then closes its form. */
function ItemDeletion({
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
  const mutation = useMutation({
    ...deleteItemMutationOptions(projectId),
    onSuccess: () =>
      navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, item: undefined }),
      }),
  });

  return (
    <Button
      type='button'
      variant={confirming ? 'destructive' : 'ghost'}
      className='cursor-pointer'
      disabled={mutation.isPending}
      onClick={() => {
        if (!confirming) {
          setConfirming(true);

          return;
        }

        mutation.mutate({
          data: {
            projectId,
            partId: backend?.id ?? '',
            collectionId: collection.id,
            itemId: item.id,
            expectedRevision: item.revision,
          },
        });
      }}
    >
      {confirming ? <Check /> : <Trash2 />}
      {confirming ? 'Delete item' : 'Delete'}
    </Button>
  );
}
