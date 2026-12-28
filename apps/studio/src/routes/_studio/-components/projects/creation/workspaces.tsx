import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useWorkspace } from '../../../-hooks/workspace';
import { WorkspaceAvatar } from '../../navigation/workspace-avatar';

const cardClass =
  'h-auto items-start justify-start whitespace-normal p-4 text-left';

/** The workspaces that are not known yet, among the cards. */
function WorkspaceCardSkeletons() {
  return ['w-24', 'w-32'].map((width) => (
    <Button
      key={width}
      type='button'
      variant='outline'
      aria-hidden='true'
      disabled
      className={cardClass}
    >
      <Skeleton className='size-8 shrink-0 rounded-lg' />
      <span className='min-w-0'>
        <span className='flex h-5 items-center'>
          <Skeleton className={cn('h-3.5', width)} />
        </span>
        <span className='mt-1 flex h-4 items-center'>
          <Skeleton className='h-3 w-16' />
        </span>
      </span>
    </Button>
  ));
}

/** How many projects a workspace has, once they are known. */
function ProjectCount({
  count,
  failed,
}: {
  count: number | undefined;
  failed: boolean;
}) {
  if (count !== undefined) {
    return `${count} ${count === 1 ? 'project' : 'projects'}`;
  }

  return failed ? (
    'Projects unavailable'
  ) : (
    <Skeleton className='my-0.5 h-3 w-16' />
  );
}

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
      {workspaces.isError && (
        <p role='alert'>
          Could not load workspaces.{' '}
          <Button variant='link' onClick={() => void workspaces.refetch()}>
            Try again
          </Button>
        </p>
      )}
      <div
        aria-busy={workspaces.isPending}
        className='grid gap-3 sm:grid-cols-2'
      >
        {workspaces.isPending && <WorkspaceCardSkeletons />}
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
              className={cardClass}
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
                  <ProjectCount
                    count={projectCount}
                    failed={applications.isError}
                  />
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
            className={cardClass}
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
