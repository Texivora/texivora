import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { findIcons } from '@texivora/icons-plugin';
import type { IconRef } from '@texivora/kernel';
import { Input } from '@texivora/ui/components/input';
import { type ComponentProps, useState } from 'react';
import { iconsQueryOptions } from '../../-utils/icons';
import { NoPacks } from './no-packs';
import { PackIcons, PackIconsSkeleton } from './pack-icons';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

// Its height stays the same while a search leaves fewer icons.
function IconSearchArea(props: Omit<ComponentProps<'div'>, 'className'>) {
  return <div className='flex h-96 min-h-0 flex-col gap-3' {...props} />;
}

function IconSearchInput(props: ComponentProps<typeof Input>) {
  return (
    <Input
      type='search'
      aria-label='Search icons'
      placeholder='Search icons'
      {...props}
    />
  );
}

function IconSearchResults(props: Omit<ComponentProps<'div'>, 'className'>) {
  return (
    <div className='min-h-0 flex-1 space-y-4 overflow-y-auto' {...props} />
  );
}

/** Searches the icons of every pack the project has installed. */
export function IconSearch({ onPick }: { onPick: (icon: IconRef) => void }) {
  const { projectId } = projectRoute.useParams();
  const packs = useQuery(iconsQueryOptions(projectId));
  const [search, setSearch] = useState('');

  if (packs.isPending) {
    return (
      // Another field than the one that takes the focus once there are icons.
      <IconSearchArea key='loading' role='status' aria-label='Loading icons'>
        <IconSearchInput disabled />
        <IconSearchResults>
          <PackIconsSkeleton />
        </IconSearchResults>
      </IconSearchArea>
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
    <IconSearchArea>
      <IconSearchInput
        autoFocus
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <IconSearchResults>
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
      </IconSearchResults>
    </IconSearchArea>
  );
}
