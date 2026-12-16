import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Check, Eraser, RotateCcw, TriangleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import { fieldTypeLabels } from '../../-utils/collection-presets';
import {
  eraseFieldMutationOptions,
  type FieldsPreview,
  type ProjectCollection,
} from '../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
}

function quoted(examples: string[]) {
  return examples.map((example) => `“${example}”`).join(', ');
}

/**
 * What saving would do to live items, shown before a save that empties
 * values or leaves a newly required field empty.
 */
export function FieldChangesReview({ preview }: { preview: FieldsPreview }) {
  const lost = preview.changes.filter((change) => change.lost > 0);
  const missing = preview.required.filter((entry) => entry.missing > 0);

  return (
    <div
      role='alert'
      className='flex gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm'
    >
      <TriangleAlert className='mt-0.5 size-4 shrink-0 text-amber-600' />
      <div className='space-y-1'>
        <p className='font-medium'>Saving changes live items</p>
        <ul className='space-y-1 text-muted-foreground'>
          {lost.map((change) => (
            <li key={change.fieldId}>
              {change.lost} of {change.values} {change.name} values can’t be
              converted and will be emptied, such as {quoted(change.examples)}.
            </li>
          ))}
          {missing.map((entry) => (
            <li key={entry.fieldId}>
              {entry.missing === 1
                ? `1 item has no ${entry.name}`
                : `${entry.missing} items have no ${entry.name}`}
              , so it can’t be published again until it’s filled in.
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * Erases a removed field's values from every item, on a second click. The
 * collection's form starts again afterwards, so it waits for a form without
 * unsaved changes.
 */
function EraseValues({
  collection,
  field,
  editing,
}: {
  collection: ProjectCollection;
  field: CollectionField;
  editing: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const [confirming, setConfirming] = useState(false);
  const mutation = useMutation({
    ...eraseFieldMutationOptions(projectId),
    onSuccess: () => notify.success(`Erased the values of ${field.name}`),
    onError: (error) =>
      notify.error(`${field.name} was not erased`, errorMessage(error)),
  });

  return (
    <Button
      type='button'
      size='sm'
      variant={confirming ? 'destructive' : 'ghost'}
      className='cursor-pointer'
      disabled={editing || mutation.isPending}
      title={editing ? 'Save or discard your changes first.' : undefined}
      aria-label={
        confirming
          ? `Erase ${field.name} for good`
          : `Erase the values of ${field.name}`
      }
      onBlur={() => setConfirming(false)}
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
            fieldId: field.id,
            expectedRevision: collection.revision,
          },
        });
      }}
    >
      {confirming ? <Check /> : <Eraser />}
      {confirming ? 'Erase for good' : 'Erase values'}
    </Button>
  );
}

/**
 * The collection's removed fields, whose values items keep for older
 * releases. Each can be listed again, or have its values erased.
 */
export function RemovedFields({
  collection,
  listed,
  editing,
  full,
  onRestore,
}: {
  collection: ProjectCollection;
  /** IDs of the fields the form lists, including ones restored in it. */
  listed: readonly string[];
  /** Whether the form has unsaved changes. */
  editing: boolean;
  /** Whether the form already lists as many fields as a collection takes. */
  full: boolean;
  onRestore: (field: CollectionField) => void;
}) {
  const headingId = useId();
  const removed = collection.retiredFields.filter(
    (entry) => !listed.includes(entry.field.id),
  );

  if (removed.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className='space-y-2'>
      <div>
        <h3 id={headingId} className='text-sm font-medium'>
          Removed fields
        </h3>
        <p className='text-xs text-muted-foreground'>
          Items keep these values, so older releases still show them. Restore a
          field to use it again, or erase its values for good.
        </p>
      </div>
      <ul className='space-y-1'>
        {removed.map(({ field, erasedAt }) => (
          <li
            key={field.id}
            className='flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm'
          >
            <span className='min-w-0 flex-1 truncate'>
              {field.name}
              <span className='text-muted-foreground'>
                {' · '}
                {fieldTypeLabels[field.type]}
                {' · '}
                {erasedAt === null ? 'Values kept' : 'Values erased'}
              </span>
            </span>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='cursor-pointer'
              aria-label={`Restore ${field.name}`}
              disabled={full}
              onClick={() => onRestore(field)}
            >
              <RotateCcw />
              Restore
            </Button>
            {erasedAt === null && (
              <EraseValues
                collection={collection}
                field={field}
                editing={editing}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
