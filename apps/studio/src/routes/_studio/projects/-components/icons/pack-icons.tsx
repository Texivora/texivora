import { useQueries } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { IconRef } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { useState } from 'react';
import { findIcons, iconFile, iconTitle } from '../../-utils/icon-names';
import { type InstalledPack, iconFileQueryOptions } from '../../-utils/icons';
import { PackIcon } from './drawing';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** How many icons are shown at first, and added by Show more. */
const pageSize = 48;

/** The icons of one pack that match a search, a few rows at a time. */
export function PackIcons({
  pack,
  search,
  onPick,
}: {
  pack: InstalledPack;
  search: string;
  onPick: (icon: IconRef) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const [limit, setLimit] = useState(pageSize);
  const found = findIcons(pack, search);
  const shown = found.slice(0, limit);
  const files = [...new Set(shown.map((name) => iconFile(pack, name)!))];
  const drawings = useQueries({
    queries: files.map((file) => iconFileQueryOptions(projectId, pack, file)),
    combine: (results) => ({
      icons: new Map(
        results.flatMap(({ data }) => (data ? Object.entries(data) : [])),
      ),
      failed: results.some((result) => result.isError),
    }),
  });

  if (found.length === 0) {
    return null;
  }

  return (
    <section aria-label={pack.name} className='space-y-2'>
      <h3 className='text-xs font-medium text-muted-foreground'>{pack.name}</h3>
      {drawings.failed && (
        <p role='alert' className='text-sm'>
          Unable to load some of the icons.
        </p>
      )}
      <ul className='grid grid-cols-8 gap-1'>
        {shown.map((name) => {
          const icon = drawings.icons.get(name);

          return (
            <li key={name}>
              <Button
                type='button'
                size='icon-sm'
                variant='ghost'
                title={iconTitle(name)}
                aria-label={iconTitle(name)}
                className='cursor-pointer'
                onClick={() => onPick({ pack: pack.id, name })}
              >
                {icon && <PackIcon icon={icon} />}
              </Button>
            </li>
          );
        })}
      </ul>
      {found.length > limit && (
        <Button
          type='button'
          size='sm'
          variant='ghost'
          className='w-full cursor-pointer'
          onClick={() => setLimit(limit + pageSize)}
        >
          Show more
        </Button>
      )}
    </section>
  );
}
