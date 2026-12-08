import { Button } from '@texivora/ui/components/button';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWorkspace } from '../../../-hooks/workspace';
import { WorkspaceAvatar } from '../../navigation/workspace-avatar';

export function CreationWorkspaces({
  disabled,
  onSelect,
  onCreate,
  children,
}: {
  disabled: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  children?: ReactNode;
}) {
  const { workspaces, applications } = useWorkspace();

  return (
    <div className='space-y-4'>
      {workspaces.isPending && <p role='status'>Loading workspaces…</p>}
      {workspaces.isError && (
        <p role='alert'>
          Could not load workspaces.{' '}
          <Button variant='link' onClick={() => void workspaces.refetch()}>
            Try again
          </Button>
        </p>
      )}
      <div className='grid gap-3 sm:grid-cols-2'>
        {workspaces.data?.map((workspace) => {
          const projectCount = applications.data?.filter(
            (project) => project.workspaceId === workspace.id,
          ).length;

          return (
            <Button
              variant='outline'
              key={workspace.id}
              type='button'
              data-slot='workspace-card'
              data-workspace-id={workspace.id}
              aria-label={workspace.name}
              disabled={disabled}
              className='h-auto items-start justify-start whitespace-normal p-4 text-left'
              onClick={() => onSelect(workspace.id)}
            >
              <WorkspaceAvatar
                name={workspace.name}
                imageUrl={workspace.imageUrl}
                className='size-8 shrink-0 rounded-lg'
              />
              <span className='min-w-0'>
                <span className='block truncate font-medium'>
                  {workspace.name}
                </span>
                <span className='mt-1 block text-xs font-normal text-muted-foreground'>
                  {projectCount === undefined
                    ? applications.isError
                      ? 'Projects unavailable'
                      : 'Loading projects…'
                    : `${projectCount} ${projectCount === 1 ? 'project' : 'projects'}`}
                </span>
              </span>
            </Button>
          );
        })}
        {children ?? (
          <Button
            type='button'
            aria-label='New workspace'
            variant='outline'
            className='h-auto items-start justify-start whitespace-normal p-4 text-left'
            disabled={disabled}
            onClick={onCreate}
          >
            <Plus className='mt-1 size-5 shrink-0' />
            <span>
              <span className='block font-medium'>New workspace</span>
              <span className='mt-1 block text-xs font-normal text-muted-foreground'>
                Create a workspace for this project.
              </span>
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}
