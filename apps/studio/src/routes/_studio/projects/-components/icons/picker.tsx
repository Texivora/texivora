import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import type { IconRef } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { type ReactNode, useState } from 'react';
import { useProjectPermission } from '../../-hooks/project-access';
import { findIcons } from '../../-utils/icon-names';
import { iconsQueryOptions } from '../../-utils/icons';
import { PackIcons } from './pack-icons';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Chooses an icon from the packs the project has installed. */
export function IconPicker({
  onPick,
  children,
}: {
  onPick: (icon: IconRef) => void;
  /** The button that opens it. */
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('design');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const packs = useQuery({ ...iconsQueryOptions(projectId), enabled: open });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSearch('');
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        aria-label='Icons'
        className={cn(
          'gap-3 p-3',
          // Stays put while a search leaves fewer icons.
          !!packs.data?.length && 'h-[26rem]',
        )}
        side='top'
      >
        {packs.isPending ? (
          <p className='flex items-center gap-2 text-sm text-muted-foreground'>
            <Spinner /> Loading icons
          </p>
        ) : packs.isError ? (
          <p role='alert' className='text-sm'>
            Unable to load the icons.
          </p>
        ) : packs.data.length === 0 ? (
          <div className='flex flex-col items-center gap-3 py-4 text-center text-sm text-balance text-muted-foreground'>
            <p>Icons come from packs, and this project has none yet.</p>
            {canDesign && (
              <Button asChild size='sm' variant='outline'>
                <Link to='/projects/$projectId/plugins' params={{ projectId }}>
                  Install a pack
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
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
                  onPick={(icon) => {
                    setOpen(false);
                    setSearch('');
                    onPick(icon);
                  }}
                />
              ))}
              {packs.data.every(
                (pack) => findIcons(pack, search).length === 0,
              ) && (
                <p className='py-6 text-center text-sm text-muted-foreground'>
                  No icons match.
                </p>
              )}
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
