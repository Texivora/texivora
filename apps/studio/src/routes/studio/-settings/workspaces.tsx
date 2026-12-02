import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { WorkspaceAvatar } from '../-components/workspace-avatar';
import { WorkspaceForm } from '../workspaces/-components/form';
import { WorkspaceImageEditor } from '../workspaces/-components/image-editor';
import { SettingsFilter } from './filter';
import { WorkspacesSettingsLayout } from './layout';
import { settingsWorkspaceQueryOptions } from './queries';
import { useSettings } from './use-settings';

export function WorkspaceSettings() {
  const {
    user,
    isDetail,
    selected: workspace,
    workspaces,
    applications,
    settingsQuery,
  } = useSettings();

  const results = useQuery({
    ...settingsWorkspaceQueryOptions(user.id, settingsQuery),
    enabled: !isDetail,
    placeholderData: keepPreviousData,
  });

  if (isDetail) {
    if (!workspace) {
      return (
        <WorkspacesSettingsLayout
          title='Workspace unavailable'
          description='This workspace is unavailable or you do not have access.'
        />
      );
    }

    return (
      <WorkspacesSettingsLayout
        title={workspace.name}
        description='Make this workspace your own. Changes apply to everyone with access.'
      >
        <section className='space-y-4' aria-labelledby='workspace-general'>
          <h3 id='workspace-general' className='text-sm font-semibold'>
            General
          </h3>
          <WorkspaceForm key={workspace.id} />
        </section>
        <section className='space-y-4' aria-labelledby='workspace-brand'>
          <h3 id='workspace-brand' className='text-sm font-semibold'>
            Appearance
          </h3>
          <WorkspaceImageEditor />
        </section>
        <section
          className='flex flex-wrap items-center justify-between gap-4 border-t pt-6'
          aria-labelledby='workspace-danger'
        >
          <div className='space-y-1'>
            <h3 id='workspace-danger' className='text-sm font-semibold'>
              Delete workspace
            </h3>
            <p className='text-sm text-muted-foreground'>
              Revoke access to this workspace and all its applications.
            </p>
          </div>
          <Button variant='destructive' asChild>
            <Link
              to='/studio/workspaces/$workspaceId'
              params={{ workspaceId: workspace.id }}
              search={{ panel: 'delete' }}
            >
              <Trash2 />
              Delete workspace
            </Link>
          </Button>
        </section>
      </WorkspacesSettingsLayout>
    );
  }

  const matches = results.data ?? [];

  return (
    <WorkspacesSettingsLayout>
      <p className='text-sm text-muted-foreground'>
        {workspaces.data?.length ?? 0} workspaces
      </p>
      <div className='flex flex-wrap items-center gap-3'>
        <SettingsFilter />
        <Button asChild className='h-10 px-3 py-2'>
          <Link to='/studio/workspaces' search={{ editor: 'new' }}>
            <Plus />
            New workspace
          </Link>
        </Button>
      </div>
      {results.isFetching && (
        <p role='status' className='text-sm text-muted-foreground'>
          Updating workspaces…
        </p>
      )}
      {results.isError && (
        <p role='alert'>Unable to filter workspaces. Please try again.</p>
      )}
      <div className='overflow-hidden rounded-xl border bg-card/30'>
        {matches.map((item) => (
          <Link
            key={item.id}
            to='/studio/settings/workspaces/$workspaceId'
            params={{ workspaceId: item.id }}
            className='group flex items-center gap-4 border-b p-4 transition-colors last:border-b-0 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none md:px-5'
          >
            <WorkspaceAvatar
              name={item.name}
              imageUrl={item.imageUrl}
              className='size-10 shrink-0 rounded-xl'
            />
            <span className='min-w-0 flex-1'>
              <span className='block truncate text-sm font-medium'>
                {item.name}
              </span>
              <span className='mt-1 block text-xs text-muted-foreground'>
                {applications.data?.filter(
                  (application) => application.workspaceId === item.id,
                ).length ?? 0}{' '}
                applications
              </span>
            </span>
            <ChevronRight
              aria-hidden='true'
              className='size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5'
            />
          </Link>
        ))}
        {!results.isPending && !results.isError && matches.length === 0 && (
          <p className='p-8 text-center text-sm text-muted-foreground'>
            No workspaces found.
          </p>
        )}
      </div>
    </WorkspacesSettingsLayout>
  );
}
