import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pageRoleOf } from '@texivora/kernel';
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
import { deletePage } from '../../../../../server/functions';
import { useStudioTabs } from '../../../-components/tabs/state';
import { applicationQueryOptions } from '../../../-utils/queries';
import { pageQueryOptions, pagesQueryOptions } from '../../-utils/pages';

/** Confirms deleting a page, then reports the page to show instead. */
export function PageDeletion({
  projectId,
  partId,
  page,
  open,
  onOpenChange,
  onDeleted,
}: {
  projectId: string;
  partId: string;
  page:
    | { id: string; name: string; revision: number; slug: string | null }
    | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (id: string, remaining: string) => void;
}) {
  const queryClient = useQueryClient();
  const tabs = useStudioTabs();
  const mutation = useMutation({
    mutationFn: deletePage,
    onSuccess: async () => {
      if (page) {
        tabs.setDraft(`${projectId}/${page.id}`, undefined);
        queryClient.removeQueries({
          queryKey: pageQueryOptions(projectId, partId, page.id).queryKey,
        });
        // The project list names the page each app opens at.
        void queryClient.invalidateQueries({
          queryKey: applicationQueryOptions().queryKey,
        });
        await queryClient.invalidateQueries({
          queryKey: pagesQueryOptions(projectId, partId).queryKey,
        });
        const remaining = await queryClient.fetchQuery(
          pagesQueryOptions(projectId, partId),
        );
        onOpenChange(false);

        if (remaining[0]) {
          onDeleted(page.id, remaining[0].id);
        }
      }
    },
  });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) {
          mutation.reset();
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {page?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {pageRoleOf(page?.slug)
              ? 'Your site goes back to the default design from the next publish. You can recover this one in Activity.'
              : 'This removes the page from your project and discards its unsaved draft. You can recover it in Activity. Links to this page will stop working.'}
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
                    partId,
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
  );
}
