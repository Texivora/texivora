import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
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
import { deletePlugin } from '../../../../../../server/functions';
import { notify } from '../../../../-utils/notify';
import { type ProjectPlugin, refreshPlugins } from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Deletes a plugin that the workspace added, after asking. */
export function PluginDeleteButton({
  plugin: { id, name, origin },
}: {
  plugin: ProjectPlugin;
}) {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deletePlugin({ data: { projectId, pluginId: id } }),
    onSuccess: async () => {
      // Its page is left before the list no longer has it.
      await navigate({
        to: '/projects/$projectId/plugins',
        params: { projectId },
        replace: true,
      });
      notify.success(`Deleted ${name}`);
      await refreshPlugins(client, projectId);
    },
    onError: (cause) => notify.error(`${name} was not deleted`, cause.message),
  });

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
            onClick={() => remove.mutate()}
          >
            Delete plugin
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
