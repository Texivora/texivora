import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Plus } from 'lucide-react';
import { pagesQueryOptions } from '../../-utils/pages';

export function PageNavigation({
  projectId,
  preview = false,
}: {
  projectId: string;
  preview?: boolean;
}) {
  const pages = useQuery(pagesQueryOptions(projectId));
  const { pageId } = useParams({ strict: false });
  const navigate = useNavigate();

  function setCreating() {
    if (pageId && !preview) {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, panel: 'new-page' }),
      });
    } else {
      void navigate({
        to: '/projects/$projectId/pages/$pageId',
        params: { projectId, pageId: projectId },
        search: { panel: 'new-page' },
      });
    }
  }

  return (
    <nav aria-label='Pages' className='mb-5'>
      <div className='mb-2 flex items-center justify-between'>
        <h2 className='text-xs font-semibold'>Pages</h2>
        <Button
          variant='ghost'
          size='icon-xs'
          aria-label='Add page'
          className='cursor-pointer'
          onClick={setCreating}
        >
          <Plus />
        </Button>
      </div>
      <div className='sm:hidden'>
        <Select
          value={pageId}
          onValueChange={(id) =>
            void navigate({
              to: '/projects/$projectId/pages/$pageId',
              params: { projectId, pageId: id },
              search: {},
            })
          }
        >
          <SelectTrigger aria-label='Select page'>
            <SelectValue placeholder='Select page' />
          </SelectTrigger>
          <SelectContent>
            {pages.data?.map((page) => (
              <SelectItem key={page.id} value={page.id}>
                {page.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className='hidden sm:block'>
        {pages.isError ? (
          <Button
            variant='ghost'
            size='sm'
            className='cursor-pointer'
            onClick={() => void pages.refetch()}
          >
            Retry pages
          </Button>
        ) : (
          pages.data?.map((page) => (
            <ContextMenu key={page.id}>
              <ContextMenuTrigger asChild>
                <Button
                  variant={page.id === pageId ? 'secondary' : 'ghost'}
                  size='sm'
                  asChild
                  className='mb-1 w-full justify-start truncate'
                >
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{}}
                    aria-current={page.id === pageId ? 'page' : undefined}
                    className='cursor-pointer'
                  >
                    {page.name}
                  </Link>
                </Button>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem className='cursor-pointer' asChild>
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{}}
                  >
                    Edit page
                  </Link>
                </ContextMenuItem>
                <ContextMenuItem className='cursor-pointer' asChild>
                  <Link
                    to='/projects/$projectId/pages/$pageId'
                    params={{ projectId, pageId: page.id }}
                    search={{ view: 'preview' }}
                  >
                    Preview page
                  </Link>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))
        )}
      </div>
    </nav>
  );
}
