import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { ItemEnvironment } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import {
  Check,
  ChevronDown,
  Copy,
  FlaskConical,
  Globe,
  type LucideIcon,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { notify } from '../../../../-utils/notify';
import { useBackendPart } from '../../../-hooks/backend-part';
import { useItemEnvironment } from '../../../-hooks/item-environment';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  copyLiveItemsMutationOptions,
  dataActivityQueryOptions,
  type ProjectCollection,
} from '../../../-utils/collections';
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

const environments: {
  value: ItemEnvironment;
  name: string;
  icon: LucideIcon;
}[] = [
  { value: 'development', name: 'Development', icon: FlaskConical },
  { value: 'live', name: 'Live', icon: Globe },
];

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000_000],
  ['month', 2_592_000_000],
  ['week', 604_800_000],
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
];

/** How long ago a moment was, as in "5 minutes ago" or "yesterday". */
function ago(at: number) {
  const elapsed = at - Date.now();
  const [unit, size] = units.find(
    ([, length]) => Math.abs(elapsed) >= length,
  ) ?? ['second', 1000];

  return Math.abs(elapsed) < 60_000
    ? 'just now'
    : relative.format(Math.round(elapsed / size), unit);
}

/**
 * Chooses the Data screen's data: development data to design with, or live
 * data, the real content published sites show. Each choice says when it
 * was last published and edited. Only roles that design see development
 * data, so only they get the choice.
 */
export function DataEnvironmentMenu({
  disabled = false,
}: {
  disabled?: boolean;
}) {
  const environment = useItemEnvironment();
  const canDesign = useProjectPermission('design');
  const navigate = useNavigate();
  const shown = environments.find((item) => item.value === environment)!;

  if (!canDesign) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size='sm'
          variant='ghost'
          disabled={disabled}
          aria-label={`Data environment: ${shown.name}`}
          className='cursor-pointer'
        >
          <shown.icon className='size-4' />
          {shown.name}
          <ChevronDown className='size-4 opacity-60' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start' className='w-72'>
        <DropdownMenuRadioGroup
          value={environment}
          onValueChange={(next) =>
            void navigate({
              to: '.',
              resetScroll: false,
              // The open item and page belong to the other data.
              search: (previous) => ({
                ...previous,
                env: next === 'live' ? 'live' : undefined,
                item: undefined,
                page: undefined,
              }),
            })
          }
        >
          {environments.map((item) => (
            <EnvironmentOption key={item.value} {...item} />
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * When an environment's data last changed, and when the latest of its items
 * still published was published.
 */
type DataActivity = {
  lastEdited: number | null;
  lastPublished: number | null;
};

function publishedText(
  environment: ItemEnvironment,
  activity: DataActivity | undefined,
) {
  if (environment === 'development') {
    return 'Never published';
  }

  if (!activity) {
    return '';
  }

  return activity.lastPublished
    ? `Published ${ago(activity.lastPublished)}`
    : 'Nothing published yet';
}

function editedText(activity: DataActivity | undefined, failed: boolean) {
  if (failed) {
    return 'Activity unavailable';
  }

  if (!activity) {
    return <Skeleton className='h-3 w-24' />;
  }

  return activity.lastEdited
    ? `Edited ${ago(activity.lastEdited)}`
    : 'No edits yet';
}

/** One environment: its name and last publish, then its last edit. */
function EnvironmentOption({
  value,
  name,
  icon: Icon,
}: (typeof environments)[number]) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const { data: activity, isError } = useQuery(
    dataActivityQueryOptions(projectId, backend?.id ?? '', value),
  );

  return (
    <DropdownMenuRadioItem value={value} className='cursor-pointer items-start'>
      <div className='grid min-w-0 flex-1 gap-0.5'>
        <div className='flex items-center gap-2'>
          <Icon className='size-4' />
          <span className='font-medium'>{name}</span>
          <span className='ml-auto truncate text-xs text-muted-foreground'>
            {publishedText(value, activity)}
          </span>
        </div>
        <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          <Pencil className='size-3' />
          {editedText(activity, isError)}
        </div>
      </div>
    </DropdownMenuRadioItem>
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
