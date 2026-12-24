import { getRouteApi, useLocation } from '@tanstack/react-router';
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
import { useEffect, useSyncExternalStore } from 'react';
import {
  finishLiveEdit,
  pendingLiveEdit,
  subscribeLiveEdit,
} from '../../../-utils/live-edit';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** A session acknowledgement before the first write, never on a read. */
export function LiveEditDialog() {
  const { projectId } = projectRoute.useParams();
  const href = useLocation({ select: (location) => location.href });
  const pending = useSyncExternalStore(
    subscribeLiveEdit,
    pendingLiveEdit,
    () => undefined,
  );
  useEffect(() => () => finishLiveEdit(projectId, false), [projectId, href]);

  return (
    <AlertDialog
      open={pending?.projectId === projectId}
      onOpenChange={(open) => {
        if (!open) {
          finishLiveEdit(projectId, false);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Edit live data?</AlertDialogTitle>
          <AlertDialogDescription>
            These changes affect live content. Published items can be visible on
            your live site. Continue editing live data for this project during
            this session?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => finishLiveEdit(projectId, true)}>
            Continue editing live data
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
