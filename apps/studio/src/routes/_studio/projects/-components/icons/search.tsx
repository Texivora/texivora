import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { IconRef } from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import { Spinner } from '@texivora/ui/components/spinner';
import { useState } from 'react';
import { findIcons } from '../../-utils/icon-names';
import { iconsQueryOptions } from '../../-utils/icons';
import { NoPacks } from './no-packs';
import { PackIcons } from './pack-icons';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Searches the icons of every pack the project has installed. */
export function IconSearch({ onPick }: { onPick: (icon: IconRef) => void }) {
  const { projectId } = projectRoute.useParams();
  const packs = useQuery(iconsQueryOptions(projectId));
  const [search, setSearch] = useState('');

  if (packs.isPending) {
    return (
      <p className='flex items-center gap-2 text-sm text-muted-foreground'>
        <Spinner /> Loading icons
      </p>
    );
  }

  if (packs.isError) {
    return (
      <p role='alert' className='text-sm'>
        Unable to load the icons.
      </p>
    );
  }

  if (packs.data.length === 0) {
    return <NoPacks />;
  }

  const found = packs.data.some((pack) => findIcons(pack, search).length > 0);

  return (
    // Its height stays the same while a search leaves fewer icons.
    <div className='flex h-96 min-h-0 flex-col gap-3'>
      <Input
        autoFocus
        type='search'
        aria-label='Search icons'
        placeholder='Search icons'
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className='min-h-0 flex-1 space-y-4 overflow-y-auto'>
        {packs.data.map((pack) => (
          <PackIcons
            // A new search starts from its first icons.
            key={`${pack.id} ${search}`}
            pack={pack}
            search={search}
            onPick={onPick}
          />
        ))}
        {!found && (
          <p className='py-6 text-center text-sm text-muted-foreground'>
            No icons match.
          </p>
        )}
      </div>
    </div>
  );
}
