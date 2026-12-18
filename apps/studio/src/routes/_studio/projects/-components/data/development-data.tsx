import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { Spinner } from '@texivora/ui/components/spinner';
import { Check, ChevronDown, Copy, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import { useItemEnvironment } from '../../-hooks/item-environment';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  addSampleItemsMutationOptions,
  copyLiveItemsMutationOptions,
  type ProjectCollection,
} from '../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
}

/** Adds made-up items to the collection's development data. */
function useAddSampleItems(collection: ProjectCollection) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const mutation = useMutation({
    ...addSampleItemsMutationOptions(projectId),
    onSuccess: () => notify.success('Added sample items'),
    onError: (error) =>
      notify.error('Sample items not added', errorMessage(error)),
  });

  return {
    pending: mutation.isPending,
    add: () =>
      mutation.mutate({
        data: {
          projectId,
          partId: backend?.id ?? '',
          collectionId: collection.id,
        },
      }),
  };
}

/** Replaces the collection's development data with copies of its live items. */
function useCopyLiveItems(collection: ProjectCollection) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const mutation = useMutation({
    ...copyLiveItemsMutationOptions(projectId),
    onSuccess: () => notify.success('Copied live data'),
    onError: (error) =>
      notify.error('Live data not copied', errorMessage(error)),
  });

  return {
    pending: mutation.isPending,
    copy: () =>
      mutation.mutate({
        data: {
          projectId,
          partId: backend?.id ?? '',
          collectionId: collection.id,
        },
      }),
  };
}

/**
 * Switches the Data screen between live data, the real content published
 * sites show, and development data to design with. Only roles that design
 * see development data.
 */
export function DataEnvironmentSwitch() {
  const environment = useItemEnvironment();
  const canDesign = useProjectPermission('design');
  const navigate = useNavigate();

  if (!canDesign) {
    return null;
  }

  return (
    <SegmentedControl
      aria-label='Data'
      value={environment}
      onValueChange={(value) =>
        void navigate({
          to: '.',
          resetScroll: false,
          // The open item and page belong to the other data.
          search: (previous) => ({
            ...previous,
            env: value === 'development' ? 'development' : undefined,
            item: undefined,
            page: undefined,
          }),
        })
      }
    >
      <SegmentedControlItem value='live' className='h-7 w-auto px-2.5'>
        Live
      </SegmentedControlItem>
      <SegmentedControlItem value='development' className='h-7 w-auto px-2.5'>
        Development
      </SegmentedControlItem>
    </SegmentedControl>
  );
}

/**
 * Fills the collection's development data: more sample items, or copies of
 * its live items in place of what is there, on a second choice to confirm.
 */
export function DevelopmentDataMenu({
  collection,
}: {
  collection: ProjectCollection;
}) {
  const samples = useAddSampleItems(collection);
  const live = useCopyLiveItems(collection);
  const [confirming, setConfirming] = useState(false);

  return (
    <DropdownMenu onOpenChange={() => setConfirming(false)}>
      <DropdownMenuTrigger asChild>
        <Button size='sm' variant='outline'>
          {samples.pending || live.pending ? (
            <Spinner />
          ) : (
            <Sparkles className='size-4' />
          )}
          Fill
          <ChevronDown className='size-4 opacity-60' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuItem
          className='cursor-pointer'
          disabled={samples.pending}
          onSelect={samples.add}
        >
          <Sparkles />
          Add sample items
        </DropdownMenuItem>
        <DropdownMenuItem
          className='cursor-pointer'
          disabled={live.pending}
          onSelect={(event) => {
            if (!confirming) {
              // The menu stays open for the second, confirming choice.
              event.preventDefault();
              setConfirming(true);

              return;
            }

            live.copy();
          }}
        >
          {confirming ? <Check /> : <Copy />}
          {confirming ? 'Replace development data' : 'Copy live data'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Empty development data, and the two ways to fill it. */
export function DevelopmentDataEmpty({
  collection,
}: {
  collection: ProjectCollection;
}) {
  const samples = useAddSampleItems(collection);
  const live = useCopyLiveItems(collection);

  return (
    <div className='flex flex-col items-center gap-3'>
      <span>
        No development data. Design with made-up items, or with a copy of the
        live ones.
      </span>
      <div className='flex items-center gap-2'>
        <Button
          size='sm'
          variant='outline'
          disabled={samples.pending}
          onClick={samples.add}
        >
          {samples.pending ? <Spinner /> : <Sparkles className='size-4' />}
          Add sample items
        </Button>
        <Button
          size='sm'
          variant='outline'
          disabled={live.pending}
          onClick={live.copy}
        >
          {live.pending ? <Spinner /> : <Copy className='size-4' />}
          Copy live data
        </Button>
      </div>
    </div>
  );
}
