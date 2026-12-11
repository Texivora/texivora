import { useMutation } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { ArchiveRestore } from 'lucide-react';
import { type listProjects, restorePart } from '../../../../server/functions';

export function PausedPages({
  project,
  partId,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  partId: string;
}) {
  const part = project.parts.find((item) => item.id === partId);
  const mutation = useMutation({
    mutationFn: restorePart,
    onSettled: (_data, _error, _variables, _result, { client }) =>
      client.invalidateQueries({ queryKey: ['applications'] }),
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
