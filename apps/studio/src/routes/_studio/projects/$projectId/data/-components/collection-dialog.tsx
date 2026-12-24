import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  type CollectionFields,
  type CollectionFieldType,
  changedFields,
  collectionFields,
  collectionName,
  collectionSlug,
  maximumCollectionFields,
  newlyRequiredFields,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Label } from '@texivora/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Switch } from '@texivora/ui/components/switch';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { useBackendPart } from '../../../-hooks/backend-part';
import {
  createCollectionMutationOptions,
  deleteCollectionMutationOptions,
  type FieldsPreview,
  freshView,
  type ProjectCollection,
  previewFieldsMutationOptions,
  saveCollectionMutationOptions,
} from '../../../-utils/collections';
import {
  type CollectionPreset,
  collectionPresets,
  fieldOfType,
  fieldTypeLabels,
  presetFields,
} from '../-utils/collection-presets';
import { DateAutofillSelect } from './date-autofill-select';
import { FieldChangesReview, RemovedFields } from './field-changes';
import { ReferenceTarget } from './reference-target';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

const schema = z.object({
  name: collectionName,
  // Empty: a new collection's address comes from its name; a saved one keeps its own.
  slug: collectionSlug.or(z.literal('')),
  fields: collectionFields,
});

type CollectionFormValues = z.input<typeof schema>;

/** A preview of what saving these fields does, and the fields, as JSON. */
type FieldsReview = { fields: string; preview: FieldsPreview };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

/** Lists a choice field's options as text, one per comma. */
function optionsText(options: readonly string[]) {
  return options.join(', ');
}

/**
 * Whether saving `fields` changes live values: a field whose type or choices
 * changed, or one that became required.
 */
function changesValues(
  collection: ProjectCollection,
  fields: CollectionFields,
) {
  const previous = [
    ...collection.fields,
    ...collection.retiredFields.map((entry) => entry.field),
  ];

  return (
    changedFields(previous, fields).length > 0 ||
    newlyRequiredFields(collection.fields, fields).length > 0
  );
}

function submitLabel(
  collection: ProjectCollection | undefined,
  review: FieldsReview | undefined,
) {
  if (!collection) {
    return 'Create collection';
  }

  return review ? 'Save anyway' : 'Save';
}

/** Whether a preview found values that would be emptied or left empty. */
function needsConfirming(preview: FieldsPreview) {
  return (
    preview.changes.some((change) => change.lost > 0) ||
    preview.required.some((entry) => entry.missing > 0)
  );
}

function parseOptions(text: string) {
  return text
    .split(',')
    .map((option) => option.trim())
    .filter(Boolean);
}

/**
 * Creates a collection, or changes the shown one's name, address and fields,
 * as the URL's `fields` says, so Back closes it.
 */
export function CollectionDialog({
  collection,
}: {
  /** The collection whose fields are edited; absent for a new one. */
  collection: ProjectCollection | undefined;
}) {
  const { projectId } = projectRoute.useParams();
  const { fields: mode } = dataRoute.useSearch();
  const navigate = useNavigate();

  // A new collection shows once created, on its first page.
  function close(collectionId?: string) {
    if (collectionId === undefined) {
      void navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, fields: undefined }),
      });

      return;
    }

    void navigate({
      from: '/projects/$projectId/data',
      to: '/projects/$projectId/data/$collectionId',
      params: { projectId, collectionId },
      resetScroll: false,
      search: (previous) => ({ ...previous, ...freshView }),
    });
  }

  if (mode === 'new') {
    return <CollectionForm key='new' onClose={close} />;
  }

  if (mode === 'edit' && collection) {
    return (
      <CollectionForm
        key={`${collection.id}-${collection.revision}`}
        collection={collection}
        onClose={close}
      />
    );
  }

  return null;
}

function CollectionForm({
  collection,
  onClose,
}: {
  collection?: ProjectCollection;
  onClose: (collectionId?: string) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const partId = backend?.id ?? '';
  const create = useMutation(createCollectionMutationOptions(projectId));
  const save = useMutation(saveCollectionMutationOptions(projectId));
  const preview = useMutation(previewFieldsMutationOptions());
  const mutation = collection ? save : create;
  // Shown before a save that empties live values; saving the same fields
  // again goes ahead.
  const [review, setReview] = useState<FieldsReview>();
  const defaultValues: CollectionFormValues = collection
    ? {
        name: collection.name,
        slug: collection.slug,
        fields: collection.fields,
      }
    : {
        name: collectionPresets.posts.name,
        slug: '',
        fields: presetFields('posts'),
      };
  const form = useForm({
    defaultValues,
    validators: { onSubmit: schema },
    onSubmit: async ({ value: input }) => {
      const value = schema.parse(input);
      const slug = value.slug === '' ? {} : { slug: value.slug };

      if (collection && changesValues(collection, value.fields)) {
        const fields = JSON.stringify(value.fields);

        if (review?.fields !== fields) {
          const found = await preview.mutateAsync({
            data: {
              projectId,
              partId,
              collectionId: collection.id,
              fields: value.fields,
            },
          });

          if (needsConfirming(found)) {
            setReview({ fields, preview: found });

            return;
          }
        }
      }

      if (collection) {
        await save.mutateAsync({
          data: {
            projectId,
            partId,
            collectionId: collection.id,
            expectedRevision: collection.revision,
            name: value.name,
            fields: value.fields,
            ...slug,
          },
        });
        onClose();

        return;
      }

      const created = await create.mutateAsync({
        data: {
          projectId,
          partId,
          name: value.name,
          fields: value.fields,
          ...slug,
        },
      });
      onClose(created.id);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      {/* A fixed height, so adding fields scrolls them instead of growing it. */}
      <DialogContent className='flex h-[min(42rem,90dvh)] flex-col overflow-hidden sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>
            {collection ? `Edit ${collection.name}` : 'New collection'}
          </DialogTitle>
          <DialogDescription>
            {collection
              ? 'Renaming a field keeps its values, and changing its type converts them. Removing one keeps its values for older releases until you erase them.'
              : 'A collection holds items with the same fields, such as blog posts or products.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className='flex min-h-0 flex-1 flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit().catch(() => undefined);
          }}
        >
          {!collection && (
            <Field className='gap-1'>
              <FieldLabel htmlFor='collection-preset'>Start from</FieldLabel>
              <Select
                defaultValue='posts'
                onValueChange={(value) => {
                  const preset = value as CollectionPreset;
                  form.setFieldValue('name', collectionPresets[preset].name);
                  form.setFieldValue('fields', presetFields(preset));
                }}
              >
                <SelectTrigger id='collection-preset' className='w-full'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(collectionPresets).map(([key, preset]) => (
                    <SelectItem key={key} value={key}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <div className='grid gap-4 sm:grid-cols-2'>
            <form.Field name='name'>
              {(field) => (
                <Field className='gap-1'>
                  <FieldLabel htmlFor='collection-name'>Name</FieldLabel>
                  <Input
                    id='collection-name'
                    value={field.state.value}
                    maxLength={60}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
            <form.Field name='slug'>
              {(field) => (
                <Field className='gap-1'>
                  <FieldLabel htmlFor='collection-slug'>URL path</FieldLabel>
                  <div className='relative'>
                    <span
                      aria-hidden='true'
                      className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground'
                    >
                      /
                    </span>
                    <Input
                      id='collection-slug'
                      className='pl-6 font-mono'
                      aria-describedby='collection-slug-help'
                      value={field.state.value}
                      placeholder={collection ? undefined : 'from-the-name'}
                      maxLength={64}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                  </div>
                  {field.state.meta.errors.length > 0 ? (
                    <FieldError errors={field.state.meta.errors} />
                  ) : (
                    <FieldDescription id='collection-slug-help'>
                      Where its items' pages live, as in /
                      {field.state.value || 'posts'}/my-first-post.
                    </FieldDescription>
                  )}
                </Field>
              )}
            </form.Field>
          </div>
          <form.Field name='fields' mode='array'>
            {(fields) => (
              <fieldset className='flex min-h-0 flex-1 flex-col gap-2'>
                <legend className='mb-2 text-sm font-medium'>Fields</legend>
                {/* Only the fields scroll; the rest of the dialog stays put. */}
                <div className='-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1'>
                  <ul className='space-y-2'>
                    {fields.state.value.map((listed, index) => (
                      // Each row reads its own value, so a type change keeps
                      // what was just typed in the row.
                      <form.Field key={listed.id} name={`fields[${index}]`}>
                        {(row) => (
                          <li className='grid grid-cols-[minmax(0,1fr)_9rem_auto_auto] items-center gap-2'>
                            <form.Field name={`fields[${index}].name`}>
                              {(field) => (
                                <Input
                                  aria-label={`Field ${index + 1} name`}
                                  aria-invalid={
                                    field.state.meta.errors.length > 0
                                  }
                                  value={field.state.value}
                                  maxLength={60}
                                  onChange={(event) =>
                                    field.handleChange(event.target.value)
                                  }
                                />
                              )}
                            </form.Field>
                            <Select
                              value={row.state.value.type}
                              onValueChange={(type) =>
                                row.handleChange(
                                  fieldOfType(
                                    {
                                      ...row.state.value,
                                      required:
                                        row.state.value.required ?? false,
                                    },
                                    type as CollectionFieldType,
                                  ),
                                )
                              }
                            >
                              <SelectTrigger
                                aria-label={`Field ${index + 1} type`}
                                className='w-full'
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(fieldTypeLabels).map(
                                  ([type, label]) => (
                                    <SelectItem key={type} value={type}>
                                      {label}
                                    </SelectItem>
                                  ),
                                )}
                              </SelectContent>
                            </Select>
                            <form.Field name={`fields[${index}].required`}>
                              {(field) => (
                                <div className='flex items-center gap-1.5'>
                                  <Switch
                                    id={`field-${listed.id}-required`}
                                    checked={field.state.value}
                                    onCheckedChange={field.handleChange}
                                  />
                                  <Label
                                    htmlFor={`field-${listed.id}-required`}
                                    className='text-xs font-normal text-muted-foreground'
                                  >
                                    Required
                                  </Label>
                                </div>
                              )}
                            </form.Field>
                            <Button
                              type='button'
                              size='icon'
                              variant='ghost'
                              aria-label={`Remove field ${index + 1}`}
                              className='cursor-pointer'
                              // A collection keeps at least one field.
                              disabled={fields.state.value.length === 1}
                              onClick={() => fields.removeValue(index)}
                            >
                              <Trash2 />
                            </Button>
                            {row.state.value.type === 'reference' && (
                              <form.Field
                                name={`fields[${index}].collectionId`}
                              >
                                {(target) => (
                                  <Field className='col-span-4 gap-1'>
                                    <ReferenceTarget
                                      label={`Field ${index + 1} collection`}
                                      collectionId={target.state.value}
                                      ownId={collection?.id}
                                      invalid={
                                        target.state.meta.errors.length > 0
                                      }
                                      onChange={target.handleChange}
                                    />
                                    <FieldError
                                      errors={target.state.meta.errors}
                                    />
                                  </Field>
                                )}
                              </form.Field>
                            )}
                            {row.state.value.type === 'date' && (
                              <DateAutofillSelect
                                label={`Field ${index + 1} autofill`}
                                value={row.state.value.autofill}
                                onChange={(autofill) =>
                                  row.handleChange({
                                    ...row.state.value,
                                    type: 'date',
                                    autofill,
                                  })
                                }
                              />
                            )}
                            {row.state.value.type === 'choice' && (
                              <Input
                                aria-label={`Field ${index + 1} options`}
                                className='col-span-4'
                                defaultValue={optionsText(
                                  row.state.value.options,
                                )}
                                placeholder='Options, separated by commas'
                                onChange={(event) =>
                                  row.handleChange({
                                    ...row.state.value,
                                    type: 'choice',
                                    options: parseOptions(event.target.value),
                                  })
                                }
                              />
                            )}
                          </li>
                        )}
                      </form.Field>
                    ))}
                  </ul>
                  {collection && (
                    <form.Subscribe selector={(state) => state.isDirty}>
                      {(dirty) => (
                        <RemovedFields
                          collection={collection}
                          listed={fields.state.value.map((field) => field.id)}
                          editing={dirty}
                          full={
                            fields.state.value.length >= maximumCollectionFields
                          }
                          onRestore={(field) => fields.pushValue(field)}
                        />
                      )}
                    </form.Subscribe>
                  )}
                </div>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  className='shrink-0 cursor-pointer self-start'
                  disabled={
                    fields.state.value.length >= maximumCollectionFields
                  }
                  onClick={() =>
                    fields.pushValue({
                      id: crypto.randomUUID(),
                      name: '',
                      type: 'text',
                      required: false,
                    })
                  }
                >
                  <Plus />
                  Add field
                </Button>
                <FieldError
                  errors={
                    fields.state.meta.errors.length > 0
                      ? [
                          {
                            message:
                              'Give every field its own name, and every choice an option.',
                          },
                        ]
                      : []
                  }
                />
              </fieldset>
            )}
          </form.Field>
          {review && <FieldChangesReview preview={review.preview} />}
          {mutation.isError && (
            <p role='alert' className='text-sm text-destructive'>
              {errorMessage(mutation.error, 'Unable to save this collection.')}
            </p>
          )}
          {preview.isError && (
            <p role='alert' className='text-sm text-destructive'>
              {errorMessage(preview.error, 'Unable to check these changes.')}
            </p>
          )}
          <DialogFooter className='gap-2 sm:justify-between'>
            {collection ? (
              <CollectionDeletion collection={collection} />
            ) : (
              <span />
            )}
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(pending) => (
                <Button
                  type='submit'
                  disabled={pending}
                  className='cursor-pointer'
                >
                  {submitLabel(collection, review)}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Deletes a collection on a second click, without another dialog. */
function CollectionDeletion({ collection }: { collection: ProjectCollection }) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const mutation = useMutation({
    ...deleteCollectionMutationOptions(projectId),
    // The first remaining collection shows next.
    onSuccess: () =>
      navigate({
        from: '/projects/$projectId/data',
        to: '/projects/$projectId/data',
        params: { projectId },
        resetScroll: false,
        search: (previous) => ({ ...previous, ...freshView }),
      }),
  });

  return (
    <div className='flex items-center gap-2'>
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
              expectedRevision: collection.revision,
            },
          });
        }}
      >
        {confirming ? <Check /> : <Trash2 />}
        {confirming ? 'Delete with its items' : 'Delete collection'}
      </Button>
      {mutation.isError && (
        <p role='alert' className='text-sm text-destructive'>
          {errorMessage(mutation.error, 'Unable to delete this collection.')}
        </p>
      )}
    </div>
  );
}
