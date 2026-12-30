import { useCore } from '@texivora/core-plugin/react';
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
import { type ReactNode, useState } from 'react';

/**
 * Gives its content what updates the app, and asks first when some changes
 * could not be saved.
 */
export function UpdateAction({
  children,
}: {
  children: (update: () => Promise<void>) => ReactNode;
}) {
  const core = useCore();
  const [isAsking, setIsAsking] = useState(false);
  const [isLost, setIsLost] = useState(false);

  async function update() {
    const answer = await core.action('refresh', { evenUnsaved: false });
    setIsLost(answer === 'lost');
    setIsAsking(answer !== 'refreshing');
  }

  return (
    <>
      {children(update)}
      <AlertDialog open={isAsking} onOpenChange={setIsAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refresh with unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              {isLost
                ? 'Some of them are in a form, and refreshing loses those. Save them first to keep them.'
                : 'They are kept in this browser tab and come back after refreshing, but saving them first is safer.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className='cursor-pointer'>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className='cursor-pointer'
              onClick={() => void core.action('refresh', { evenUnsaved: true })}
            >
              Refresh
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
