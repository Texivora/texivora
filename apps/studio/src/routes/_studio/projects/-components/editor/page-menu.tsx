import { getRouteApi, Link } from '@tanstack/react-router';
import { pageRoleOf } from '@texivora/kernel';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { PageDeletion } from './page-deletion';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function PageMenu({
  partId,
  page,
  count,
  onDeleted,
  children,
}: {
  partId: string;
  page?: {
    id: string;
    name: string;
    revision: number;
    slug: string | null;
  };
  /** How many pages the app has besides Not found and Error. */
  count: number;
  onDeleted: (id: string, remaining: string) => void;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger
          className='contents'
          onContextMenu={(event) => event.stopPropagation()}
        >
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent aria-label='Page actions'>
          <ContextMenuItem asChild>
            <Link
              to='.'
              search={(previous) => ({ ...previous, panel: 'new-page' })}
            >
              <Plus />
              Add page
            </Link>
          </ContextMenuItem>
          {page && (
            <ContextMenuItem
              disabled={count <= 1 && !pageRoleOf(page.slug)}
              className='text-destructive'
              onSelect={() => setConfirm(true)}
            >
              <Trash2 />
              Delete page
            </ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>
      <PageDeletion
        projectId={projectId}
        partId={partId}
        page={page}
        open={confirm}
        onOpenChange={setConfirm}
        onDeleted={onDeleted}
      />
    </>
  );
}
