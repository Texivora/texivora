import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { findOpenPacks } from '@texivora/icons-plugin';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { useDeferredValue, useState } from 'react';
import { notify } from '../../../../../-utils/notify';
import {
  addOpenPackMutationOptions,
  openPacksQueryOptions,
} from '../../../../-utils/icon-packs';
import { useProjectPlugins } from '../../-hooks/project-plugins';
import { OpenPackRow } from './open-pack-row';
import { PackProgress } from './pack-progress';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** How many packs are shown at first, and added by Show more. */
const pageSize = 12;

/** The packs that are free to use under their license, to search and add. */
export function OpenPacks({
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
        <PackProgress
          label={`Adding ${add.variables.name}`}
          percent={progress}
        />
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
