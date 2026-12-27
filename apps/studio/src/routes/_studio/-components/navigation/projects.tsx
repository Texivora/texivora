import { Link } from '@tanstack/react-router';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@texivora/ui/components/sidebar';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import { useProjectSidebar } from '../../-hooks/project-sidebar';
import { useWorkspace } from '../../-hooks/workspace';
import { SettingsLink } from '../../-settings/link';
import { projectHref } from '../../projects/-utils/project-href';
import { NewProjectLink } from '../projects/creation/link';
import { ApplicationIcon } from '../projects/icon';
import { NewTabLink } from '../tabs/new-tab-link';
import { useProjectPreview } from './preview';

const names = ['w-24', 'w-32', 'w-20'];

/** The projects while they load, as icons alone where there is little room. */
function ProjectsSkeleton({ compact }: { compact: boolean }) {
  return (
    <div role='status' aria-label='Loading projects' className='space-y-1'>
      {names.map((width) =>
        compact ? (
          <div key={width} className='flex size-10 items-center justify-center'>
            <Skeleton className='size-5' />
          </div>
        ) : (
          <div key={width} className='flex h-8 items-center gap-2 p-2'>
            <Skeleton className='size-5 shrink-0' />
            <Skeleton className={cn('h-3.5', width)} />
          </div>
        ),
      )}
    </div>
  );
}

export function StudioNavigation() {
  const {
    applications: query,
    workspaces,
    selectedId,
    selected,
    applicationId,
  } = useWorkspace();
  const preview = useProjectPreview();
  const { setOpenMobile, state, isMobile } = useSidebar();
  const sidebarVisible = useProjectSidebar();
  const compact =
    Boolean(applicationId) || (state === 'collapsed' && !isMobile);
  // An open project already shows its sidebar; only preview while it is hidden.
  const previews = compact && !(applicationId && sidebarVisible);
  const applications = (query.data ?? [])
    .filter(
      (application) => !selectedId || application.workspaceId === selectedId,
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  function applicationTooltip(application: {
    name: string;
    workspaceId: string;
  }) {
    if (selectedId) {
      return application.name;
    }

    const workspaceName = workspaces.data?.find(
      (workspace) => workspace.id === application.workspaceId,
    )?.name;

    return workspaceName
      ? `${application.name} — ${workspaceName}`
      : application.name;
  }

  return (
    <SidebarGroup className={cn({ 'p-0': compact })}>
      <nav aria-label='Project navigation'>
        {!compact && (
          <>
            <SidebarGroupLabel>Projects</SidebarGroupLabel>
            {selected && applications.length ? (
              <SidebarGroupAction asChild>
                <NewProjectLink
                  aria-label='New project'
                  onClick={() => setOpenMobile(false)}
                >
                  <Plus />
                </NewProjectLink>
              </SidebarGroupAction>
            ) : null}
          </>
        )}
        <SidebarGroupContent>
          <SidebarMenu className={cn({ 'items-center': compact })}>
            {query.isPending ? (
              <SidebarMenuItem>
                <ProjectsSkeleton compact={compact} />
              </SidebarMenuItem>
            ) : query.isError ? (
              <SidebarMenuItem>
                <p className='px-2 py-2 text-xs text-muted-foreground'>
                  Unable to load projects.
                </p>
                <SidebarMenuButton onClick={() => void query.refetch()}>
                  Retry
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : applications.length ? (
              applications.map((application) => (
                <SidebarMenuItem key={application.id}>
                  <ContextMenu>
                    <ContextMenuTrigger asChild>
                      <SidebarMenuButton
                        asChild
                        isActive={application.id === applicationId}
                        className={cn({
                          'justify-center rounded-xl group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:p-0! data-[active=true]:bg-secondary data-[active=true]:text-secondary-foreground':
                            compact,
                        })}
                        tooltip={applicationTooltip(application)}
                      >
                        <Link
                          to={projectHref(application)}
                          aria-label={application.name}
                          onPointerEnter={() => {
                            if (previews) {
                              preview.show(application.id);
                            }
                          }}
                          onPointerLeave={preview.leave}
                          onFocus={() => {
                            if (previews) {
                              preview.show(application.id);
                            }
                          }}
                          onBlur={preview.leave}
                          aria-current={
                            application.id === applicationId
                              ? 'page'
                              : undefined
                          }
                          onClick={() => {
                            setOpenMobile(false);
                            preview.close();
                          }}
                        >
                          <ApplicationIcon
                            name={application.name}
                            url={application.icon.url}
                            monogramColor={application.icon.monogramColor}
                            className='size-5 shrink-0 text-[0.5rem]'
                          />
                          <span className={cn({ 'sr-only': compact })}>
                            {application.name}
                          </span>
                        </Link>
                      </SidebarMenuButton>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                      <ContextMenuItem asChild>
                        <Link to={projectHref(application)}>Open project</Link>
                      </ContextMenuItem>
                      <ContextMenuItem asChild>
                        <NewTabLink href={projectHref(application)}>
                          Open in new tab
                        </NewTabLink>
                      </ContextMenuItem>
                      {workspaces.data?.some(
                        (workspace) => workspace.id === application.workspaceId,
                      ) && (
                        <ContextMenuItem asChild>
                          <SettingsLink path={`applications/${application.id}`}>
                            Project settings
                          </SettingsLink>
                        </ContextMenuItem>
                      )}
                    </ContextMenuContent>
                  </ContextMenu>
                </SidebarMenuItem>
              ))
            ) : compact ? (
              selected ? (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip='New project'>
                    <NewProjectLink aria-label='New project'>
                      <Plus />
                    </NewProjectLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null
            ) : (
              <SidebarMenuItem>
                <p className='px-2 py-2 text-xs leading-relaxed text-muted-foreground'>
                  No projects in this workspace yet.
                </p>
                {selected ? (
                  <SidebarMenuButton asChild>
                    <NewProjectLink onClick={() => setOpenMobile(false)}>
                      <Plus />
                      New project
                    </NewProjectLink>
                  </SidebarMenuButton>
                ) : null}
              </SidebarMenuItem>
            )}
            {compact && selected && applications.length > 0 && (
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip='New project'>
                  <NewProjectLink
                    aria-label='New project'
                    onClick={() => setOpenMobile(false)}
                  >
                    <Plus />
                  </NewProjectLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroupContent>
      </nav>
    </SidebarGroup>
  );
}
