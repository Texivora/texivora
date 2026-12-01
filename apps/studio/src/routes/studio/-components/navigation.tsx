import { Link } from '@tanstack/react-router';

import { AppWindow, Plus } from 'lucide-react';

import { SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@management-platform/ui/components/sidebar';

import { Button } from '@management-platform/ui/components/button';

import { useWorkspace } from '../-hooks/workspace';

import { cn } from '@management-platform/ui/lib/utils';

export function StudioNavigation() {
  const { applications: query, selectedId, selected, applicationId } = useWorkspace();
  const { setOpenMobile, state, isMobile } = useSidebar();
  const compact = state === 'collapsed' && !isMobile;
  const applications =
    query.data
      ?.filter((application) => !selectedId || application.workspaceId === selectedId)
      .sort((a, b) => a.name.localeCompare(b.name)) ?? [];

  return (
    <nav aria-label="Application navigation">
      {!compact ? (
        <div className="mb-2 flex items-center px-1">
          {selected && applications.length ? (
            <Button asChild variant="ghost" size="icon" className="size-7" aria-label="Add application">
              <Link
                to="/studio/workspaces/$workspaceId"
                params={{ workspaceId: selected.id }}
                search={{ panel: 'create-application' }}
                onClick={() => setOpenMobile(false)}
              >
                <Plus className="size-4" />
              </Link>
            </Button>
          ) : null}
          <SidebarGroupLabel className="px-2 text-sm font-semibold text-foreground">Applications</SidebarGroupLabel>
        </div>
      ) : null}
      <SidebarMenu>
        {query.isPending ? (
          <SidebarMenuItem>
            <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
              Loading applications…
            </p>
          </SidebarMenuItem>
        ) : query.isError ? (
          <SidebarMenuItem>
            <div className="px-3 py-2 text-xs text-muted-foreground">
              Unable to load applications.
              <Button variant="link" size="sm" onClick={() => void query.refetch()}>
                Retry
              </Button>
            </div>
          </SidebarMenuItem>
        ) : applications.length ? (
          applications.map((application) => (
            <SidebarMenuItem key={application.id}>
              <SidebarMenuButton asChild isActive={application.id === applicationId} className="h-10" tooltip={application.name}>
                <Link
                  to="/studio/applications/$applicationId"
                  params={{ applicationId: application.id }}
                  aria-label={application.name}
                  onClick={() => setOpenMobile(false)}
                >
                  <AppWindow className="size-4" />
                  <span className={cn('truncate', { 'sr-only': compact })}>{application.name}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))
        ) : compact ? (
          selected ? (
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Add application">
                <Link
                  to="/studio/workspaces/$workspaceId"
                  params={{ workspaceId: selected.id }}
                  search={{ panel: 'create-application' }}
                  aria-label="Add application"
                >
                  <Plus />
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null
        ) : (
          <SidebarMenuItem>
            <div className="space-y-3 px-3 py-2">
              <p className="text-xs leading-relaxed text-muted-foreground">No applications in this workspace yet.</p>
              {selected ? (
                <Button asChild size="sm" className="w-full">
                  <Link
                    to="/studio/workspaces/$workspaceId"
                    params={{ workspaceId: selected.id }}
                    search={{ panel: 'create-application' }}
                    onClick={() => setOpenMobile(false)}
                  >
                    <Plus />
                    Add application
                  </Link>
                </Button>
              ) : null}
            </div>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </nav>
  );
}
