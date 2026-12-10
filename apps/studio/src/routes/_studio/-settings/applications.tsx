import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import {
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { ChevronRight, Plus } from 'lucide-react';
import { setProjectCanvasView } from '../../../server/functions';
import { WorkspaceAvatar } from '../-components/navigation/workspace-avatar';
import { ApplicationForm } from '../-components/projects/form';
import { ApplicationIcon } from '../-components/projects/icon';
import { applicationQueryOptions } from '../-utils/queries';
import { ApplicationIconPicker } from '../applications/-components/icon-picker';
import { SharingPanel } from '../applications/-components/sharing';
import { CanvasViewSetting } from './canvas-view';
import { SettingsFilter } from './filter';
import { ApplicationsSettingsLayout } from './layout';
import { SettingsLink } from './link';
import { ProjectSettingsType } from './project-type';
import { settingsApplicationQueryOptions } from './queries';
import { useSettings } from './use-settings';
import { SettingsWorkspaceFilter } from './workspace-filter';

export function ApplicationSettings() {
  const {
    workspaceFilter,
    isDetail,
    application,
    selected,
    applications,
    workspaces,
    settingsQuery,
  } = useSettings();

  const queryClient = useQueryClient();
  const results = useQuery({
    ...settingsApplicationQueryOptions(settingsQuery, workspaceFilter),
    enabled: !isDetail,
    placeholderData: keepPreviousData,
  });

  if (isDetail) {
    if (!application || !selected) {
      return (
        <ApplicationsSettingsLayout
          title='Project unavailable'
          description='You need workspace owner access to manage this project.'
        />
      );
    }

    return (
      <ApplicationsSettingsLayout
        title={application.name}
        description={`Manage project details in ${selected.name}.`}
      >
        <SettingsSection aria-labelledby='application-general'>
          <SettingsTitle id='application-general'>General</SettingsTitle>
          <ApplicationForm key={application.id} />
        </SettingsSection>
        <ProjectSettingsType project={application} />
        <SettingsSection aria-labelledby='project-canvas-title'>
          <SettingsTitle id='project-canvas-title'>Canvas</SettingsTitle>
          <CanvasViewSetting
            id='project-canvas-view'
            value={application.canvasView}
            inheritLabel='Workspace default'
            description='The view pages in this project open in.'
            onSave={async (canvasView) => {
              await setProjectCanvasView({
                data: { id: application.id, canvasView },
              });
              await queryClient.invalidateQueries({
                queryKey: applicationQueryOptions().queryKey,
              });
            }}
          />
        </SettingsSection>
        <SettingsSection aria-labelledby='project-sharing-title'>
          <SettingsTitle
            id='project-sharing-title'
            className='px-4 text-base font-semibold'
          >
            Sharing and access
          </SettingsTitle>
          <SharingPanel
            key={application.id}
            applicationId={application.id}
            embedded
          />
        </SettingsSection>
        <SettingsSection aria-labelledby='application-icon-title'>
          <SettingsTitle
            id='application-icon-title'
            className='px-4 text-base font-semibold'
          >
            Icon
          </SettingsTitle>
          <ApplicationIconPicker
            key={application.id}
            application={application}
          />
        </SettingsSection>
      </ApplicationsSettingsLayout>
    );
  }

  const ownedIds = new Set(workspaces.data?.map((item) => item.id));
  const managed =
    applications.data?.filter((item) => ownedIds.has(item.workspaceId)) ?? [];
  const matches = results.data ?? [];

  return (
    <ApplicationsSettingsLayout>
      <p className='text-sm text-muted-foreground max-md:hidden'>
        {managed.length} applications · Select an application to manage its
        details.
      </p>
      <div className='flex flex-wrap items-center gap-3'>
        <SettingsFilter />
        <SettingsWorkspaceFilter />
        <Button asChild className='h-10 px-3 py-2'>
          <SettingsLink path='applications/new'>
            <Plus />
            Connect existing site
          </SettingsLink>
        </Button>
      </div>
      {results.isFetching && (
        <p role='status' className='text-sm text-muted-foreground'>
          Updating applications…
        </p>
      )}
      {results.isError && (
        <p role='alert'>Unable to filter projects. Please try again.</p>
      )}
      <div className='overflow-hidden rounded-xl border bg-card/30'>
        {matches.map((item) => (
          <SettingsLink
            key={item.id}
            path={`applications/${item.id}`}
            className='group flex items-center gap-4 border-b p-4 transition-colors last:border-b-0 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none md:px-5'
          >
            <ApplicationIcon
              name={item.name}
              url={item.icon.url}
              monogramColor={item.icon.monogramColor}
              className='size-10'
            />
            <span className='min-w-0 flex-1'>
              <span className='block truncate text-sm font-medium'>
                {item.name}
              </span>
              <span className='mt-1 flex items-center gap-1.5 text-xs text-muted-foreground'>
                <WorkspaceAvatar
                  name={
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.name ?? 'Workspace'
                  }
                  imageUrl={
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.imageUrl
                  }
                  className='size-4 shrink-0 rounded-sm'
                />
                <span className='truncate'>
                  {
                    workspaces.data?.find(
                      (workspace) => workspace.id === item.workspaceId,
                    )?.name
                  }
                </span>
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
            No projects found.
          </p>
        )}
      </div>
    </ApplicationsSettingsLayout>
  );
}
