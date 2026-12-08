import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { WorkspaceAvatar } from '../-components/navigation/workspace-avatar';
import { WorkspaceForm } from '../workspaces/-components/form';
import { WorkspaceImageEditor } from '../workspaces/-components/image-editor';
import { SettingsFilter } from './filter';
import { WorkspacesSettingsLayout } from './layout';
import { SettingsLink } from './link';
import { settingsWorkspaceQueryOptions } from './queries';
import { useSettings } from './use-settings';

export function WorkspaceSettings() {
  const {
    isDetail,
    selected: workspace,
    workspaces,
    applications,
    settingsQuery,
  } = useSettings();

  const results = useQuery({
    ...settingsWorkspaceQueryOptions(settingsQuery),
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
        <SettingsSection aria-labelledby='workspace-general'>
          <SettingsTitle id='workspace-general'>General</SettingsTitle>
          <WorkspaceForm key={workspace.id} />
        </SettingsSection>
        <SettingsSection aria-labelledby='workspace-brand'>
          <SettingsTitle id='workspace-brand'>Appearance</SettingsTitle>
          <WorkspaceImageEditor />
        </SettingsSection>
        <SettingsSection aria-labelledby='workspace-danger'>
          <SettingsTitle id='workspace-danger'>
            Access and deletion
          </SettingsTitle>
          <SettingsGroup>
            <SettingsRow>
              <div className='space-y-1'>
                <h4 className='text-sm font-medium'>Delete workspace</h4>
                <p className='text-sm text-muted-foreground'>
                  Revoke access to this workspace and all its projects.
                </p>
              </div>
              <div className='flex sm:justify-end'>
                <Button variant='destructive' asChild>
                  <Link
                    to='/workspaces/$workspaceId'
                    params={{ workspaceId: workspace.id }}
                    search={{ panel: 'delete' }}
                  >
                    <Trash2 />
                    Delete workspace
                  </Link>
                </Button>
              </div>
            </SettingsRow>
          </SettingsGroup>
        </SettingsSection>
      </WorkspacesSettingsLayout>
    );
  }

  const matches = results.data ?? [];

  return (
    <WorkspacesSettingsLayout>
      <p className='text-sm text-muted-foreground max-md:hidden'>
        {workspaces.data?.length ?? 0} workspaces
      </p>
      <div className='flex flex-wrap items-center gap-3'>
        <SettingsFilter />
        <Button asChild className='h-10 px-3 py-2'>
          <Link to='/workspaces' search={{ editor: 'new' }}>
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
          <SettingsLink
            key={item.id}
            path={`workspaces/${item.id}`}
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
          </SettingsLink>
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
