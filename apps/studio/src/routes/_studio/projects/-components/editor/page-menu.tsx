import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { deletePage } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { pageQueryOptions, pagesQueryOptions } from '../../-utils/pages';

export function PageMenu({
  projectId,
  page,
  count,
  onDeleted,
  children,
}: {
  projectId: string;
  page?: { id: string; name: string; revision: number };
  count: number;
  onDeleted: (id: string, remaining: string) => void;
  children: ReactNode;
}) {
  const [confirm, setConfirm] = useState(false);
  const queryClient = useQueryClient();
  const tabs = useStudioTabs();
  const mutation = useMutation({
    mutationFn: deletePage,
    onSuccess: async () => {
      if (page) {
        tabs.setDraft(`${projectId}/${page.id}`, undefined);
        queryClient.removeQueries({
          queryKey: pageQueryOptions(projectId, page.id).queryKey,
        });
        await queryClient.invalidateQueries({
          queryKey: pagesQueryOptions(projectId).queryKey,
        });
        const remaining = await queryClient.fetchQuery(
          pagesQueryOptions(projectId),
        );
        setConfirm(false);

        if (remaining[0]) {
          onDeleted(page.id, remaining[0].id);
        }
      }
    },
  });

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
              disabled={count <= 1}
              className='text-destructive'
              onSelect={() => {
                mutation.reset();
                setConfirm(true);
              }}
            >
              <Trash2 />
              Delete page
            </ContextMenuItem>
          )}
        </ContextMenuContent>
      </ContextMenu>
      <AlertDialog
        open={confirm}
        onOpenChange={(open) => {
          if (!mutation.isPending) {
            setConfirm(open);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {page?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the page from your project and discards its unsaved
              draft. Saved revisions are retained. Links to this page will stop
              working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {mutation.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Unable to delete this page. It may have changed; refresh the page
              list and try again.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={mutation.isPending || !page}
              onClick={(event) => {
                event.preventDefault();

                if (page) {
                  mutation.mutate({
                    data: {
                      projectId,
                      pageId: page.id,
                      expectedRevision: page.revision,
                    },
                  });
                }
              }}
            >
              Delete page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
