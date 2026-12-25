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
import { useEditor } from './editor';

/** Asks before leaving a page whose edits are not saved. */
export function DiscardDialog() {
  const { leaving, state } = useEditor();

  function stay() {
    leaving.reset?.();
  }

  return (
    <AlertDialog
      open={leaving.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) {
          stay();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard unsaved page changes?</AlertDialogTitle>
          <AlertDialogDescription>
            Your saved page will stay unchanged. Discard this draft to continue,
            or stay and save it first.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className='cursor-pointer' onClick={stay}>
            Stay
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={state.disabled}
            className='cursor-pointer'
            onClick={() => {
              state.discard();
              leaving.proceed?.();
            }}
          >
            Discard and continue
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
