import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { AppWindow, FileCode } from 'lucide-react';
import {
  changeProjectType,
  type listProjects,
} from '../../../../server/functions';

export function PausedPages({
  project,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
}) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: changeProjectType,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['applications'] });
    },
  });

  return (
    <div className='space-y-3 p-8'>
      <h2 className='text-lg font-semibold'>Pages are paused</h2>
      <p className='text-sm text-muted-foreground'>
        Your pages are preserved. Switch this project to continue editing.
      </p>
      <div className='flex gap-2'>
        <Button
          variant='outline'
          disabled={mutation.isPending}
          className='cursor-pointer'
          onClick={() =>
            mutation.mutate({
              data: {
                id: project.id,
                expectedRevision: project.configurationRevision,
                type: 'application',
              },
            })
          }
        >
          <AppWindow />
          Switch to Application
        </Button>
        <Button
          variant='outline'
          disabled={mutation.isPending}
          className='cursor-pointer'
          onClick={() =>
            mutation.mutate({
              data: {
                id: project.id,
                expectedRevision: project.configurationRevision,
                type: 'static-site',
              },
            })
          }
        >
          <FileCode />
          Switch to Static site
        </Button>
      </div>
      {mutation.isError && (
        <p role='alert' className='text-sm text-destructive'>
          {mutation.error instanceof Error
            ? mutation.error.message
            : 'Unable to change project type.'}
        </p>
      )}
    </div>
  );
}
