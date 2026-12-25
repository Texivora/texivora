import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Input } from '@texivora/ui/components/input';
import { Progress } from '@texivora/ui/components/progress';
import { Spinner } from '@texivora/ui/components/spinner';
import { Plus } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { notify } from '../../../../-utils/notify';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  addOpenPackMutationOptions,
  findOpenPacks,
  openPacksQueryOptions,
} from '../../../-utils/open-packs';
import { useProjectPlugins } from '../-hooks/project-plugins';
import { OpenPackRow } from './open-pack-row';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const pluginsRoute = getRouteApi('/_studio/projects/$projectId/plugins');

/** How many packs are shown at first, and added by Show more. */
const pageSize = 12;

/** Opens the open icon packs, for the owner of the workspace. */
export function AddIconPack() {
  const { add } = pluginsRoute.useSearch();
  const navigate = useNavigate();
  const canManage = useProjectPermission('manage');
  const [adding, setAdding] = useState(false);

  if (!canManage) {
    return null;
  }

  function show(open: boolean) {
    void navigate({
      to: '.',
      replace: !open,
      resetScroll: false,
      search: (previous) => ({ ...previous, add: open ? 'icons' : undefined }),
    });
  }

  return (
    <>
      <Button
        size='sm'
        variant='outline'
        className='cursor-pointer'
        onClick={() => show(true)}
      >
        <Plus />
        Add icon pack
      </Button>
      {/* The browser does the work, so it can't be closed until it is done. */}
      <Dialog
        open={add === 'icons'}
        onOpenChange={(open) => !adding && show(open)}
      >
        <DialogContent className='flex h-[80vh] flex-col sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>Add an icon pack</DialogTitle>
            <DialogDescription>
              These packs are free to use under their license. All projects in
              this workspace can install the ones you add.
            </DialogDescription>
          </DialogHeader>
          <OpenPacks onAddingChange={setAdding} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function OpenPacks({
  onAddingChange,
}: {
  onAddingChange: (adding: boolean) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const plugins = useProjectPlugins();
  const packs = useQuery(openPacksQueryOptions());
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [progress, setProgress] = useState<number | null>(null);
  const found = findOpenPacks(packs.data ?? [], useDeferredValue(search));
  const add = useMutation({
    ...addOpenPackMutationOptions(projectId, setProgress),
    onMutate: () => {
      setProgress(null);
      onAddingChange(true);
    },
    onSettled: () => onAddingChange(false),
  });

  if (packs.isPending) {
    return (
      <div className='flex flex-1 items-center justify-center'>
        <Spinner />
      </div>
    );
  }

  if (packs.isError) {
    return (
      <div role='alert' className='space-y-2 text-sm'>
        <p>{packs.error.message}</p>
        <Button size='sm' onClick={() => void packs.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <>
      <Input
        type='search'
        aria-label='Search icon packs'
        placeholder={`Search ${packs.data.length} packs`}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setLimit(pageSize);
        }}
      />
      {add.isPending && (
        <div className='space-y-1.5' role='status'>
          <Progress
            value={progress}
            aria-label={`Adding ${add.variables.name}`}
          />
          <p className='text-xs text-muted-foreground tabular-nums'>
            Adding {add.variables.name}
            {progress === null ? '…' : ` · ${progress}%`}. Keep this open until
            it is done.
          </p>
        </div>
      )}
      {add.isError && (
        <p role='alert' className='text-sm text-destructive'>
          {add.variables.name} was not added. {add.error.message}
        </p>
      )}
      <div className='min-h-0 flex-1 overflow-y-auto'>
        <ul aria-label='Icon packs' className='divide-y'>
          {found.slice(0, limit).map((pack) => (
            <li key={pack.prefix}>
              <OpenPackRow pack={pack}>
                {plugins.some(({ origin }) => origin === pack.origin) ? (
                  <span className='text-sm text-muted-foreground'>Added</span>
                ) : (
                  <Button
                    size='sm'
                    variant='outline'
                    aria-label={`Add ${pack.name}`}
                    disabled={add.isPending}
                    className='cursor-pointer'
                    onClick={() =>
                      add.mutate(pack, {
                        onSuccess: ({ pluginId, leftOut }) => {
                          notify.success(
                            `Added ${pack.name}`,
                            leftOut > 0
                              ? `${leftOut.toLocaleString()} of its icons were left out, because they use effects that icons here cannot have.`
                              : undefined,
                          );
                          void navigate({
                            to: '/projects/$projectId/plugins/$pluginId',
                            params: { projectId, pluginId },
                          });
                        },
                      })
                    }
                  >
                    Add
                  </Button>
                )}
              </OpenPackRow>
            </li>
          ))}
        </ul>
        {found.length === 0 && (
          <p
            role='status'
            className='py-8 text-center text-sm text-muted-foreground'
          >
            No packs match.
          </p>
        )}
        {found.length > limit && (
          <Button
            size='sm'
            variant='ghost'
            className='w-full cursor-pointer'
            onClick={() => setLimit(limit + pageSize)}
          >
            Show more
          </Button>
        )}
      </div>
    </>
  );
}
