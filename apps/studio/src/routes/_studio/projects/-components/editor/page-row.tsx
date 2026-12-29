import { Link, useParams, useSearch } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  Columns2,
  EyeOff,
  FileText,
  SquareArrowOutUpRight,
  Trash2,
} from 'lucide-react';
import { StudioLayersTarget } from '../../../-components/shell/header';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { useHiddenFrom } from '../../-hooks/hidden-pages';
import { SplitLink } from '../split/split-link';

/** A page in the project sidebar, with its layers beneath it while it is open. */
export function PageRow({
  projectId,
  partId,
  page,
  preview,
  onDelete,
}: {
  projectId: string;
  partId: string;
  page: { id: string; name: string };
  preview: boolean;
  /** Left out when the page has to stay. */
  onDelete?: (() => void) | undefined;
}) {
  const { pageId } = useParams({ strict: false });
  const { component } = useSearch({ strict: false });
  const hiddenFrom = useHiddenFrom(page.id).roles;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className='group/page mb-1 flex items-center gap-0.5'>
          <Button
            variant={page.id === pageId ? 'secondary' : 'ghost'}
            size='sm'
            asChild
            className='min-w-0 flex-1 justify-start'
          >
            <Link
              to='/projects/$projectId/apps/$partId/pages/$pageId'
              params={{ projectId, partId, pageId: page.id }}
              search={{}}
              aria-current={page.id === pageId ? 'page' : undefined}
              className='cursor-pointer'
            >
              <FileText className='size-3.5 shrink-0' />
              <span className='truncate'>{page.name}</span>
              {hiddenFrom.length > 0 && (
                <EyeOff
                  role='img'
                  aria-label='Hidden from some roles'
                  className='ml-auto size-3.5 shrink-0 text-muted-foreground'
                />
              )}
            </Link>
          </Button>
          {onDelete && (
            <Button
              type='button'
              variant='ghost'
              size='icon-xs'
              aria-label={`Delete ${page.name}`}
              title='Delete page'
              className='shrink-0 cursor-pointer text-muted-foreground opacity-0 group-hover/page:opacity-100 hover:text-destructive focus-visible:opacity-100'
              onClick={onDelete}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem className='cursor-pointer' asChild>
          <Link
            to='/projects/$projectId/apps/$partId/pages/$pageId'
            params={{ projectId, partId, pageId: page.id }}
            search={{}}
          >
            Edit page
          </Link>
        </ContextMenuItem>
        <ContextMenuItem className='cursor-pointer' asChild>
          <Link
            to='/projects/$projectId/apps/$partId/pages/$pageId'
            params={{ projectId, partId, pageId: page.id }}
            search={{ view: 'preview' }}
          >
            Preview page
          </Link>
        </ContextMenuItem>
        <ContextMenuItem asChild className='cursor-pointer'>
          <NewTabLink
            href={`/projects/${projectId}/apps/${partId}/pages/${page.id}`}
          >
            <SquareArrowOutUpRight />
            Open in new tab
          </NewTabLink>
        </ContextMenuItem>
        <ContextMenuItem asChild className='cursor-pointer'>
          <SplitLink
            projectId={projectId}
            pane={{ kind: 'page', part: partId, page: page.id }}
          >
            <Columns2 />
            Open in split view
          </SplitLink>
        </ContextMenuItem>
        {onDelete && (
          <ContextMenuItem
            className='cursor-pointer text-destructive'
            onSelect={onDelete}
          >
            <Trash2 />
            Delete page
          </ContextMenuItem>
        )}
      </ContextMenuContent>
      {page.id === pageId && !component && !preview && (
        <div className='ml-3 border-l pl-2'>
          <StudioLayersTarget />
        </div>
      )}
    </ContextMenu>
  );
}
