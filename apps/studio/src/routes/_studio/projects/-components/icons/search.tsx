import { useDebouncedValue } from '@tanstack/react-pacer';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { IconRef } from '@texivora/kernel';
import { SearchInput } from '@texivora/ui/components/search-input';
import { type ComponentProps, useState } from 'react';
import { iconsQueryOptions } from '../../-utils/icons';
import { FoundIcons, FoundIconsSkeleton } from './found-icons';
import { NoPacks } from './no-packs';
import { PackFilter } from './pack-filter';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

// Its height stays the same while a search leaves fewer icons.
function IconSearchArea(props: Omit<ComponentProps<'div'>, 'className'>) {
  return <div className='flex h-96 min-h-0 flex-col gap-3' {...props} />;
}

function IconSearchInput(
  props: Omit<ComponentProps<typeof SearchInput>, 'aria-label' | 'placeholder'>,
) {
  return (
    <SearchInput
      aria-label='Search icons'
      placeholder='Search icons'
      {...props}
    />
  );
}

/** Searches the icons of every pack the project has installed. */
export function IconSearch({ onPick }: { onPick: (icon: IconRef) => void }) {
  const { projectId } = projectRoute.useParams();
  const packs = useQuery(iconsQueryOptions(projectId));
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  // Every search can load files, so it waits until typing pauses.
  const [term] = useDebouncedValue(search.trim(), { wait: 150 });

  if (packs.isPending) {
    return (
      // Another field than the one that takes the focus once there are icons.
      <IconSearchArea key='loading' role='status' aria-label='Loading icons'>
        <IconSearchInput disabled value='' onValueChange={() => undefined} />
        <FoundIconsSkeleton />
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

  const isOnlyPack = packs.data.length === 1;

  return (
    <IconSearchArea>
      <IconSearchInput autoFocus value={search} onValueChange={setSearch}>
        {!isOnlyPack && (
          <PackFilter packs={packs.data} chosen={chosen} onChange={setChosen} />
        )}
      </IconSearchInput>
      <FoundIcons
        packs={
          chosen.length > 0
            ? packs.data.filter(({ id }) => chosen.includes(id))
            : packs.data
        }
        search={term}
        isOnlyPack={isOnlyPack}
        onPick={onPick}
      />
    </IconSearchArea>
  );
}
