import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  SettingsGroup,
  SettingsRow,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  setWorkspaceAgentAccess,
  setWorkspaceCanvasView,
  setWorkspaceLinkTarget,
} from '../../../server/functions';
import { WorkspaceAvatar } from '../-components/navigation/workspace-avatar';
import { NewProjectLink } from '../-components/projects/creation/link';
import { ApplicationIcon } from '../-components/projects/icon';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../-utils/queries';
import { WorkspaceForm } from '../workspaces/-components/form';
import { WorkspaceImageEditor } from '../workspaces/-components/image-editor';
import { WorkspaceMembers } from '../workspaces/-components/members';
import { WorkspaceRoles } from '../workspaces/-components/roles';
import { AgentAccessSetting } from './agent-access';
import { CanvasViewSetting } from './canvas-view';
import { SettingsFilter } from './filter';
import { WorkspacesSettingsLayout } from './layout';
import { SettingsLink } from './link';
import { LinkTargetSetting } from './link-target';
import { settingsWorkspaceQueryOptions } from './queries';
import { useSettings, useSettingsWorkspace } from './use-settings';

/** A workspace's projects while they load. */
function WorkspaceProjectsSkeleton() {
  return (
    <div role='status' aria-label='Loading projects' className='divide-y'>
      {['w-28', 'w-36', 'w-24'].map((width) => (
        <div
          key={width}
          aria-hidden='true'
          className='flex items-center gap-3 p-4'
        >
          <Skeleton className='size-8 shrink-0' />
          <span className='min-w-0 flex-1'>
            <Skeleton className={cn('h-3.5', width)} />
          </span>
          <ChevronRight className='size-4 shrink-0 text-muted-foreground' />
        </div>
      ))}
    </div>
  );
}

/** One of your workspaces: its details, look, canvas and projects. */
export function WorkspaceDetailSettings() {
  const workspace = useSettingsWorkspace();
  const { applications } = useSettings();
  const queryClient = useQueryClient();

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
      <SettingsSection aria-labelledby='workspace-agents'>
        <SettingsTitle id='workspace-agents'>Agents</SettingsTitle>
        <AgentAccessSetting
          id='workspace-agent-access'
          value={workspace.agentAccess}
          inherited={{
            label: "Each person's default",
            about:
              'Everyone’s agent works as they chose for it. A choice here is for all agents in this workspace.',
          }}
          onSave={async (access) => {
            await setWorkspaceAgentAccess({
              data: { id: workspace.id, access },
            });
            await queryClient.invalidateQueries({
              queryKey: workspaceQueryOptions().queryKey,
            });
          }}
        />
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-canvas'>
        <SettingsTitle id='workspace-canvas'>Canvas</SettingsTitle>
        <CanvasViewSetting
          id='workspace-canvas-view'
          value={workspace.canvasView}
          inheritLabel="Each person's default"
          onSave={async (canvasView) => {
            await setWorkspaceCanvasView({
              data: { id: workspace.id, canvasView },
            });
            await queryClient.invalidateQueries({
              queryKey: workspaceQueryOptions().queryKey,
            });
          }}
        >
          The view pages in this workspace open in. A project can choose its
          own.
        </CanvasViewSetting>
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-tabs'>
        <SettingsTitle id='workspace-tabs'>Tabs</SettingsTitle>
        <LinkTargetSetting
          id='workspace-link-target'
          value={workspace.linkTarget}
          inheritLabel="Each person's default"
          onSave={async (linkTarget) => {
            await setWorkspaceLinkTarget({
              data: { id: workspace.id, linkTarget },
            });
            // Projects carry their workspace's choice, so links to them
            // read it from the project list.
            await Promise.all([
              queryClient.invalidateQueries({
                queryKey: workspaceQueryOptions().queryKey,
              }),
              queryClient.invalidateQueries({
                queryKey: applicationQueryOptions().queryKey,
              }),
            ]);
          }}
        >
          The tab links in this workspace open in. A project can choose its own.
        </LinkTargetSetting>
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-projects'>
        <div className='flex items-center justify-between'>
          <SettingsTitle id='workspace-projects'>Projects</SettingsTitle>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant='ghost' size='icon-sm' asChild>
                <NewProjectLink
                  workspaceId={workspace.id}
                  className='cursor-pointer'
                >
                  <Plus className='size-4' />
                  <span className='sr-only'>New project</span>
                </NewProjectLink>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>New project</p>
            </TooltipContent>
          </Tooltip>
        </div>
        <SettingsGroup>
          {applications.isError ? (
            <div role='alert' className='p-4 text-sm'>
              Unable to load projects.{' '}
              <Button
                variant='link'
                className='cursor-pointer'
                onClick={() => void applications.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : applications.isPending ? (
            <WorkspaceProjectsSkeleton />
          ) : (
            <>
              {applications.data
                .filter((project) => project.workspaceId === workspace.id)
                .map((project) => (
                  <SettingsLink
                    key={project.id}
                    path={`applications/${project.id}`}
                    fromWorkspace={workspace.id}
                    className='group flex cursor-pointer items-center gap-3 p-4 transition-colors hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none'
                  >
                    <ApplicationIcon
                      name={project.name}
                      url={project.icon.url}
                      monogramColor={project.icon.monogramColor}
                      className='size-8 shrink-0 text-xs'
                    />
                    <span className='min-w-0 flex-1 truncate text-sm font-medium'>
                      {project.name}
                    </span>
                    <ChevronRight
                      aria-hidden='true'
                      className='size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5'
                    />
                  </SettingsLink>
                ))}
              {!applications.data.some(
                (project) => project.workspaceId === workspace.id,
              ) && (
                <p className='p-4 text-sm text-muted-foreground'>
                  No projects in this workspace yet.
                </p>
              )}
            </>
          )}
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-members'>
        <SettingsTitle id='workspace-members'>Members</SettingsTitle>
        <p className='px-4 text-sm text-muted-foreground'>
          Everyone you shared a project with. Share a project from its settings
          to add someone.
        </p>
        <WorkspaceMembers />
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-roles'>
        <SettingsTitle id='workspace-roles'>Roles</SettingsTitle>
        <p className='px-4 text-sm text-muted-foreground'>
          What someone can do in a project you share. Choose their role in the
          settings of the project.
        </p>
        <WorkspaceRoles />
      </SettingsSection>
      <SettingsSection aria-labelledby='workspace-danger'>
        <SettingsTitle id='workspace-danger'>Access and deletion</SettingsTitle>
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

/** Your workspaces, filtered by name. */
export function WorkspaceListSettings() {
  const { workspaces, applications, settingsQuery } = useSettings();
  const results = useQuery({
    ...settingsWorkspaceQueryOptions(settingsQuery),
    placeholderData: keepPreviousData,
  });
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
                projects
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
