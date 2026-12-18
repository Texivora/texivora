import { useMutation } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Label } from '@texivora/ui/components/label';
import { Spinner } from '@texivora/ui/components/spinner';
import { Switch } from '@texivora/ui/components/switch';
import { Check, ChevronDown, Copy, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { notify } from '../../../-utils/notify';
import { useBackendPart } from '../../-hooks/backend-part';
import { useItemEnvironment } from '../../-hooks/item-environment';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  copyLiveItemsMutationOptions,
  type ProjectCollection,
} from '../../-utils/collections';
import { SampleDataDialog } from './sample-data-dialog';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Try again.';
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
  const id = useId();
  const environment = useItemEnvironment();
  const canDesign = useProjectPermission('design');
  const navigate = useNavigate();

  if (!canDesign) {
    return null;
  }

  return (
    <div className='flex shrink-0 items-center gap-2'>
      <span className='text-sm'>Live</span>
      <Switch
        id={id}
        aria-label='Development data'
        checked={environment === 'development'}
        onCheckedChange={(checked) =>
          void navigate({
            to: '.',
            resetScroll: false,
            // The open item and page belong to the other data.
            search: (previous) => ({
              ...previous,
              env: checked ? 'development' : undefined,
              item: undefined,
              page: undefined,
            }),
          })
        }
      />
      <Label htmlFor={id}>Development</Label>
    </div>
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
  const [samplesOpen, setSamplesOpen] = useState(false);
  const live = useCopyLiveItems(collection);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <DropdownMenu onOpenChange={() => setConfirming(false)}>
        <DropdownMenuTrigger asChild>
          <Button size='sm' variant='outline'>
            {live.pending ? <Spinner /> : <Sparkles className='size-4' />}
            Fill
            <ChevronDown className='size-4 opacity-60' />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuItem
            className='cursor-pointer'
            onSelect={() => setSamplesOpen(true)}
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
      <SampleDataDialog
        collection={collection}
        open={samplesOpen}
        onOpenChange={setSamplesOpen}
      />
    </>
  );
}

/** Empty development data, and the two ways to fill it. */
export function DevelopmentDataEmpty({
  collection,
}: {
  collection: ProjectCollection;
}) {
  const [samplesOpen, setSamplesOpen] = useState(false);
  const live = useCopyLiveItems(collection);

  return (
    <>
      <div className='flex flex-col items-center gap-3'>
        <span>
          No development data. Design with made-up items, or with a copy of the
          live ones.
        </span>
        <div className='flex items-center gap-2'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => setSamplesOpen(true)}
          >
            <Sparkles className='size-4' />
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
      <SampleDataDialog
        collection={collection}
        open={samplesOpen}
        onOpenChange={setSamplesOpen}
      />
    </>
  );
}
