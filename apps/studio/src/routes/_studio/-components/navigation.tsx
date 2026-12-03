import { Link } from '@tanstack/react-router';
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
import { cn } from '@texivora/ui/lib/utils';
import { Plus } from 'lucide-react';
import { useWorkspace } from '../-hooks/workspace';
import { ApplicationIcon } from './application-icon';

export function StudioNavigation() {
  const {
    applications: query,
    workspaces,
    selectedId,
    selected,
    applicationId,
  } = useWorkspace();
  const { setOpenMobile, state, isMobile } = useSidebar();
  const compact = state === 'collapsed' && !isMobile;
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
    <SidebarGroup className={compact ? 'p-0' : undefined}>
      <nav aria-label='Application navigation'>
        {!compact && (
          <>
            <SidebarGroupLabel>Applications</SidebarGroupLabel>
            {selected && applications.length ? (
              <SidebarGroupAction asChild>
                <Link
                  to='/workspaces/$workspaceId'
                  params={{ workspaceId: selected.id }}
                  search={{ panel: 'create-application' }}
                  aria-label='Add application'
                  onClick={() => setOpenMobile(false)}
                >
                  <Plus />
                </Link>
              </SidebarGroupAction>
            ) : null}
          </>
        )}
        <SidebarGroupContent>
          <SidebarMenu>
            {query.isPending ? (
              <SidebarMenuItem>
                <p
                  role='status'
                  className='px-2 py-2 text-xs text-muted-foreground'
                >
                  Loading applications…
                </p>
              </SidebarMenuItem>
            ) : query.isError ? (
              <SidebarMenuItem>
                <p className='px-2 py-2 text-xs text-muted-foreground'>
                  Unable to load applications.
                </p>
                <SidebarMenuButton onClick={() => void query.refetch()}>
                  Retry
                </SidebarMenuButton>
              </SidebarMenuItem>
            ) : applications.length ? (
              applications.map((application) => (
                <SidebarMenuItem key={application.id}>
                  <SidebarMenuButton
                    asChild
                    isActive={application.id === applicationId}
                    tooltip={applicationTooltip(application)}
                  >
                    <Link
                      to='/applications/$applicationId'
                      params={{ applicationId: application.id }}
                      aria-label={application.name}
                      onClick={() => setOpenMobile(false)}
                    >
                      <ApplicationIcon
                        name={application.name}
                        url={application.icon.url}
                        monogramColor={application.icon.monogramColor}
                        className='size-5 rounded-sm text-[0.5rem]'
                      />
                      <span className={cn({ 'sr-only': compact })}>
                        {application.name}
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))
            ) : compact ? (
              selected ? (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip='Add application'>
                    <Link
                      to='/workspaces/$workspaceId'
                      params={{ workspaceId: selected.id }}
                      search={{ panel: 'create-application' }}
                      aria-label='Add application'
                    >
                      <Plus />
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null
            ) : (
              <SidebarMenuItem>
                <p className='px-2 py-2 text-xs leading-relaxed text-muted-foreground'>
                  No applications in this workspace yet.
                </p>
                {selected ? (
                  <SidebarMenuButton asChild>
                    <Link
                      to='/workspaces/$workspaceId'
                      params={{ workspaceId: selected.id }}
                      search={{ panel: 'create-application' }}
                      onClick={() => setOpenMobile(false)}
                    >
                      <Plus />
                      Add application
                    </Link>
                  </SidebarMenuButton>
                ) : null}
              </SidebarMenuItem>
            )}
          </SidebarMenu>
        </SidebarGroupContent>
      </nav>
    </SidebarGroup>
  );
}
