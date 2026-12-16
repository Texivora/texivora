import { useForm } from '@tanstack/react-form';
import {
  useMutation,
  useMutationState,
  useQueryClient,
  useSuspenseQuery,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@texivora/ui/components/sheet';
import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { useBackendPart } from '../../-hooks/backend-part';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  type CollectionItem,
  createItemMutationOptions,
  deleteItemMutationOptions,
  itemStatus,
  itemStatusLabels,
  itemsQueryOptions,
  type ProjectCollection,
  publishItemMutationOptions,
  saveItemMutationOptions,
  unpublishItemMutationOptions,
} from '../../-utils/collections';
import { FieldInput } from './field-input';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

// Empty: the address follows the title until the item is published.
const itemAddress = collectionSlug.or(z.literal(''));

type ItemFormValues = { values: ItemValues; slug: string };

/**
 * Names an item form's writes, so the last one's error outlives the form,
 * which opens again under its new revision after every save.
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
 * form built from the collection's fields.
 */
export function ItemSheet({ collection }: { collection: ProjectCollection }) {
  const { projectId } = projectRoute.useParams();
  const { item: itemId } = dataRoute.useSearch();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { data: items } = useSuspenseQuery(
    itemsQueryOptions(projectId, backend?.id ?? '', collection.id),
  );
  const item = items.find((candidate) => candidate.id === itemId);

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

  if (itemId !== 'new' && !item) {
    return null;
  }

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <SheetContent className='flex w-full flex-col gap-0 sm:max-w-lg'>
        <ItemForm
          key={item ? `${item.id}-${item.revision}` : 'new'}
          collection={collection}
          item={item}
        />
      </SheetContent>
    </Sheet>
  );
}

function ItemForm({
  collection,
  item,
}: {
  collection: ProjectCollection;
  item: CollectionItem | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const partId = backend?.id ?? '';
  const navigate = useNavigate();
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
  const defaultValues: ItemFormValues = {
    values: item?.draft ?? item?.published ?? {},
    slug: item?.slug ?? '',
  };
  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      await saveValues(value);
    },
  });

  // Saves the form, returning the saved item; a new item opens once saved.
  async function saveValues(value: ItemFormValues) {
    // Sent only when chosen, so an unpublished item's address follows its title.
    const chosen = value.slug !== '' && value.slug !== item?.slug;
    const slug = chosen ? { slug: value.slug } : {};

    if (!item) {
      const created = await create.mutateAsync({
        data: { ...scope, values: value.values, ...slug },
      });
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
        expectedRevision: item.revision,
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
    <form
      className='flex min-h-0 flex-1 flex-col'
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit().catch(() => undefined);
      }}
    >
      <SheetHeader className='border-b'>
        <SheetTitle>
          {item ? itemName(collection, item) : `New ${collection.name} item`}
        </SheetTitle>
        <SheetDescription className='flex items-center gap-2'>
          <Badge variant={status === 'published' ? 'default' : 'secondary'}>
            {itemStatusLabels[status]}
          </Badge>
          {item && <span className='font-mono text-xs'>/{item.slug}</span>}
        </SheetDescription>
      </SheetHeader>
      <div className='min-h-0 flex-1 space-y-4 overflow-y-auto p-4'>
        {collection.fields.length === 0 && (
          <p className='text-sm text-muted-foreground'>
            This collection has no fields yet.
          </p>
        )}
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
                      next === undefined ? rest : { ...rest, [field.id]: next },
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
      </div>
      {canEdit && (
        <SheetFooter className='flex-row flex-wrap items-center gap-2 border-t'>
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
                  <Button
                    type='button'
                    className='cursor-pointer'
                    disabled={
                      submitting ||
                      publish.isPending ||
                      (status === 'published' && !dirty)
                    }
                    onClick={() => void saveAndPublish().catch(() => undefined)}
                  >
                    {dirty || !item ? 'Save and publish' : 'Publish'}
                  </Button>
                </>
              )}
            </form.Subscribe>
          </div>
        </SheetFooter>
      )}
    </form>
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
