import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { useDeletePlugin } from '../-hooks/plugin-changes';

/** Deletes a plugin that the workspace added, after asking. */
export function PluginDeleteButton({ plugin }: { plugin: ProjectPlugin }) {
  const remove = useDeletePlugin(plugin);
  const { name, origin } = plugin;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size='sm'
          variant='outline'
          disabled={remove.isPending}
          className='cursor-pointer'
        >
          {remove.isPending && <Spinner />}
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {origin
              ? 'You can install it again from the open icon packs.'
              : 'No project in this workspace can install it after that.'}{' '}
            Sites that are already published keep their icons.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className='cursor-pointer'>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className='cursor-pointer'
            onClick={() => remove.mutate(plugin.id)}
          >
            Delete plugin
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
