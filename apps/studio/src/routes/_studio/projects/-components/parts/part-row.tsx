import { Link } from '@tanstack/react-router';
import { isAppPart, type PartKind } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Archive, MoreHorizontal, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { partDetails } from '../../-utils/parts';

type RowPart = { id: string; kind: PartKind; name: string };

/** A part in the project sidebar, with the open app's tools beneath it. */
export function PartRow({
  projectId,
  part,
  selected,
  actions,
  onRename,
  onArchive,
  children,
}: {
  projectId: string;
  part: RowPart;
  selected: boolean;
  /** Whether the part can be renamed and archived from here. */
  actions: { rename: boolean; archive: boolean };
  onRename: () => void;
  onArchive: () => void;
  children?: ReactNode;
}) {
  const Icon = partDetails[part.kind].icon;

  return (
    <li className='mb-1'>
      <div className='group/part flex items-center gap-0.5'>
        {isAppPart(part.kind) ? (
          <Button
            variant={selected ? 'secondary' : 'ghost'}
            size='sm'
            asChild
            className='min-w-0 flex-1 justify-start'
          >
            <Link
              to='/projects/$projectId/apps/$partId'
              params={{ projectId, partId: part.id }}
              search={{}}
              className='cursor-pointer'
            >
              <Icon className='size-4' />
              <span className='truncate'>{part.name}</span>
            </Link>
          </Button>
        ) : (
          <div className='flex h-8 min-w-0 flex-1 items-center gap-2 px-3 text-sm'>
            <Icon className='size-4 shrink-0' />
            <span className='truncate'>{part.name}</span>
            <span className='ml-auto shrink-0 text-[10px] text-muted-foreground'>
              Coming soon
            </span>
          </div>
        )}
        {(actions.rename || actions.archive) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon-xs'
                aria-label={`${part.name} actions`}
                className='shrink-0 cursor-pointer text-muted-foreground'
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              {actions.rename && (
                <DropdownMenuItem
                  className='cursor-pointer'
                  onSelect={onRename}
                >
                  <Pencil className='size-4' />
                  Rename
                </DropdownMenuItem>
              )}
              {actions.archive && (
                <DropdownMenuItem
                  className='cursor-pointer'
                  onSelect={onArchive}
                >
                  <Archive className='size-4' />
                  Archive
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {selected && children && <div className='mt-2 pl-3'>{children}</div>}
    </li>
  );
}
