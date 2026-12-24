import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CollectionField } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Check, Eraser, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { notify } from '../../../../-utils/notify';
import { useBackendPart } from '../../../-hooks/backend-part';
import {
  eraseFieldMutationOptions,
  type ProjectCollection,
  releasesUsingFieldQueryOptions,
} from '../../../-utils/collections';
import { fieldTypeLabels } from '../-utils/collection-presets';
import { FieldReleases } from './field-releases';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A removed field, which can be listed again or have its values erased from
 * every item. Erasing first shows the releases that use the field. The
 * collection's form starts again afterwards, so erasing waits for a form
 * without unsaved changes.
 */
export function RemovedField({
  collection,
  field,
  erased,
  editing,
  full,
  onRestore,
}: {
  collection: ProjectCollection;
  field: CollectionField;
  erased: boolean;
  editing: boolean;
  full: boolean;
  onRestore: () => void;
}) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const [asked, setAsked] = useState(false);
  const confirming = asked && !erased && !editing;
  // Erasing waits until the releases it affects are listed.
  const { isFetching: checking } = useQuery({
    ...releasesUsingFieldQueryOptions(projectId, collection.id, field.id),
    enabled: confirming,
  });
  const mutation = useMutation({
    ...eraseFieldMutationOptions(projectId),
    onSuccess: () => notify.success(`Erased the values of ${field.name}`),
    onError: (error) =>
      notify.error(
        `${field.name} was not erased`,
        error instanceof Error ? error.message : 'Try again.',
      ),
  });

  function erase() {
    mutation.mutate({
      data: {
        projectId,
        partId: backend?.id ?? '',
        collectionId: collection.id,
        fieldId: field.id,
        expectedRevision: collection.revision,
      },
    });
  }

  return (
    <li className='rounded-md border px-3 py-1.5 text-sm'>
      <div className='flex items-center gap-2'>
        <span className='min-w-0 flex-1 truncate'>
          {field.name}
          <span className='text-muted-foreground'>
            {' · '}
            {fieldTypeLabels[field.type]}
            {' · '}
            {erased ? 'Values erased' : 'Values kept'}
          </span>
        </span>
        {confirming ? (
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='cursor-pointer'
            disabled={mutation.isPending}
            onClick={() => setAsked(false)}
          >
            Cancel
          </Button>
        ) : (
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='cursor-pointer'
            aria-label={`Restore ${field.name}`}
            disabled={full}
            onClick={onRestore}
          >
            <RotateCcw />
            Restore
          </Button>
        )}
        {!erased && (
          <Button
            type='button'
            size='sm'
            variant={confirming ? 'destructive' : 'ghost'}
            className='cursor-pointer'
            disabled={editing || checking || mutation.isPending}
            title={editing ? 'Save or discard your changes first.' : undefined}
            aria-label={
              confirming
                ? `Erase ${field.name} for good`
                : `Erase the values of ${field.name}`
            }
            onClick={confirming ? erase : () => setAsked(true)}
          >
            {confirming ? <Check /> : <Eraser />}
            {confirming ? 'Erase for good' : 'Erase values'}
          </Button>
        )}
      </div>
      {confirming && (
        <FieldReleases collectionId={collection.id} field={field} />
      )}
    </li>
  );
}
