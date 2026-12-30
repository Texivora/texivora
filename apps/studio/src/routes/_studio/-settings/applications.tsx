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
import {
  setProjectAgentAccess,
  setProjectCanvasView,
  setProjectLinkTarget,
} from '../../../server/functions';
import { WorkspaceAvatar } from '../-components/navigation/workspace-avatar';
import { ApplicationForm } from '../-components/projects/form';
import { ApplicationIcon } from '../-components/projects/icon';
import { applicationQueryOptions } from '../-utils/queries';
import { ApplicationIconPicker } from '../applications/-components/icon-picker';
import { SharingPanel } from '../applications/-components/sharing';
import { AgentAccessSetting } from './agent-access';
import { CanvasViewSetting } from './canvas-view';
import { SettingsFilter } from './filter';
import { ApplicationsSettingsLayout } from './layout';
import { SettingsLink } from './link';
import { LinkTargetSetting } from './link-target';
import { settingsApplicationQueryOptions } from './queries';
import { useSettings, useSettingsApplication } from './use-settings';
import { SettingsWorkspaceFilter } from './workspace-filter';

/** One of your projects: its details, canvas, sharing and icon. */
export function ApplicationDetailSettings() {
  const { application, workspace } = useSettingsApplication();
  const queryClient = useQueryClient();

  return (
    <ApplicationsSettingsLayout
      title={application.name}
      description={`Manage project details in ${workspace.name}.`}
    >
      <SettingsSection aria-labelledby='application-general'>
        <SettingsTitle id='application-general'>General</SettingsTitle>
        <ApplicationForm key={application.id} />
      </SettingsSection>
      <SettingsSection aria-labelledby='project-agents-title'>
        <SettingsTitle id='project-agents-title'>Agents</SettingsTitle>
        <AgentAccessSetting
          id='project-agent-access'
          value={application.agentAccess}
          inherited={{
            label: 'Workspace default',
            about:
              'Agents work here as in the rest of the workspace. A choice here is for all agents in this project.',
          }}
          onSave={async (access) => {
            await setProjectAgentAccess({
              data: { id: application.id, access },
            });
            await queryClient.invalidateQueries({
              queryKey: applicationQueryOptions().queryKey,
            });
          }}
        />
      </SettingsSection>
      <SettingsSection aria-labelledby='project-canvas-title'>
        <SettingsTitle id='project-canvas-title'>Canvas</SettingsTitle>
        <CanvasViewSetting
          id='project-canvas-view'
          value={application.canvasView}
          inheritLabel='Workspace default'
          onSave={async (canvasView) => {
            await setProjectCanvasView({
              data: { id: application.id, canvasView },
            });
            await queryClient.invalidateQueries({
              queryKey: applicationQueryOptions().queryKey,
            });
          }}
        >
          The view pages in this project open in.
        </CanvasViewSetting>
      </SettingsSection>
      <SettingsSection aria-labelledby='project-tabs-title'>
        <SettingsTitle id='project-tabs-title'>Tabs</SettingsTitle>
        <LinkTargetSetting
          id='project-link-target'
          value={application.linkTarget}
          inheritLabel='Workspace default'
          onSave={async (linkTarget) => {
            await setProjectLinkTarget({
              data: { id: application.id, linkTarget },
            });
            await queryClient.invalidateQueries({
              queryKey: applicationQueryOptions().queryKey,
            });
          }}
        >
          The tab links to this project's pages and tools open in.
        </LinkTargetSetting>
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
          workspaceId={application.workspaceId}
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
        <ApplicationIconPicker key={application.id} />
      </SettingsSection>
    </ApplicationsSettingsLayout>
  );
}

/** Your projects, filtered by name and workspace. */
export function ApplicationListSettings() {
  const { workspaceFilter, applications, workspaces, settingsQuery } =
    useSettings();
  const results = useQuery({
    ...settingsApplicationQueryOptions(settingsQuery, workspaceFilter),
    placeholderData: keepPreviousData,
  });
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
