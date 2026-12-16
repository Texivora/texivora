import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { ChevronDown, File, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { pagesQueryOptions } from '../../-utils/pages';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function PageSwitcher({
  partId,
  pageId,
  onSelect,
  children,
}: {
  partId: string;
  pageId: string;
  onSelect: (id: string) => void;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const navigate = useNavigate();

  return (
    <div className='flex min-w-0 items-center rounded-md border border-transparent hover:border-border'>
      {children}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-xs'
            aria-label='Switch page'
            className='shrink-0 cursor-pointer'
          >
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {pages.data?.map((page) => (
            <DropdownMenuItem
              key={page.id}
              disabled={page.id === pageId}
              onSelect={() => onSelect(page.id)}
            >
              <File />
              {page.name}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            onSelect={() =>
              void navigate({
                to: '.',
                search: (previous) => ({ ...previous, panel: 'new-page' }),
              })
            }
          >
            <Plus />
            New page
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
