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
import { Button } from '@texivora/ui/components/button';
import { sizeClassLabels } from '../../../-utils/size-preview';
import { useEditor } from './editor';

/** Asks whether to delete from every size class, or only hide in this one. */
export function DeleteDialog() {
  const {
    removal: { asking, cancel, confirm, hide },
    sizes,
  } = useEditor();
  const sizeLabel = sizeClassLabels[sizes.size];

  return (
    <AlertDialog
      open={asking}
      onOpenChange={(open) => {
        if (!open) {
          cancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete from every size?</AlertDialogTitle>
          <AlertDialogDescription>
            Every size shares the same elements, so deleting removes this from
            the other layouts too. Hide it on {sizeLabel} to keep it there.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className='cursor-pointer'>
            Cancel
          </AlertDialogCancel>
          <Button
            type='button'
            variant='outline'
            className='cursor-pointer'
            onClick={hide}
          >
            Hide on {sizeLabel}
          </Button>
          <AlertDialogAction
            variant='destructive'
            className='cursor-pointer'
            onClick={confirm}
          >
            Delete everywhere
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
