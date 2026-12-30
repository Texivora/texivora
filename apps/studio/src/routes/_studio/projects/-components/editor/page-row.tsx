import { Link, useParams, useRouter, useSearch } from '@tanstack/react-router';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Columns2, SquareArrowOutUpRight, Trash2 } from 'lucide-react';
import { StudioLayersTarget } from '../../../-components/shell/header';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { SplitLink } from '../split/split-link';
import { PageMarks } from './page-controls';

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
  const router = useRouter();
  const href = `/projects/${projectId}/apps/${partId}/pages/${page.id}`;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className='group/page mb-1 flex items-center gap-0.5'>
          <SidebarItem
            label={page.name}
            icon='file'
            // With the canvas view that is chosen now.
            href={
              router.buildLocation({
                to: '/projects/$projectId/apps/$partId/pages/$pageId',
                params: { projectId, partId, pageId: page.id },
                search: {},
              }).href
            }
            isActive={page.id === pageId}
          />
          <PageMarks pageId={page.id} />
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
          <NewTabLink href={href}>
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
