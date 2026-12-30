import { useMutation } from '@tanstack/react-query';
import { useParams, useRouter } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { ArchiveRestore } from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { applicationQueryOptions } from '../../-utils/queries';
import { restorePartMutationOptions } from '../-utils/part-mutations';

export function PausedPages({
  project,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
}) {
  // Both the app and its page editor show this, so either route's app.
  const { partId } = useParams({ strict: false });
  const part = project.parts.find((item) => item.id === partId);
  const router = useRouter();
  const mutation = useMutation({
    ...restorePartMutationOptions(),
    // Reloading the route opens the restored app, even from a bookmarked link.
    onSuccess: async (_data, _variables, _result, { client }) => {
      await client.invalidateQueries({
        queryKey: applicationQueryOptions().queryKey,
      });
      await router.invalidate();
    },
  });

  if (!part?.archived) {
    return (
      <div className='space-y-3 p-8'>
        <h2 className='text-lg font-semibold'>App unavailable</h2>
        <p className='text-sm text-muted-foreground'>
          This app is not part of the project.
        </p>
      </div>
    );
  }

  // Archiving and restoring apps is for the project's owner.
  if (!allowsActions(project.actions, 'workspace.manageProject')) {
    return (
      <div className='space-y-3 p-8'>
        <h2 className='text-lg font-semibold'>{part.name} is archived</h2>
        <p className='text-sm text-muted-foreground'>
          Its pages are preserved. The project's owner can restore it.
        </p>
      </div>
    );
  }

  return (
    <div className='space-y-3 p-8'>
      <h2 className='text-lg font-semibold'>{part.name} is archived</h2>
      <p className='text-sm text-muted-foreground'>
        Its pages are preserved. Restore it to continue editing.
      </p>
      <Button
        variant='outline'
        disabled={mutation.isPending}
        className='cursor-pointer'
        onClick={() =>
          mutation.mutate({
            data: {
              projectId: project.id,
              partId: part.id,
              expectedRevision: part.revision,
            },
          })
        }
      >
        <ArchiveRestore />
        Restore {part.name}
      </Button>
      {mutation.isError && (
        <p role='alert' className='text-sm text-destructive'>
          {mutation.error instanceof Error
            ? mutation.error.message
            : 'Unable to restore this app.'}
        </p>
      )}
    </div>
  );
}
