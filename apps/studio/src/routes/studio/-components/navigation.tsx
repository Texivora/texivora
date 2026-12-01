import { Link, useParams, useRouteContext } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { AppWindow } from 'lucide-react';

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@management-platform/ui/components/sidebar';

import { Button } from '@management-platform/ui/components/button';

import { listApplications } from '../../../server/functions';

import { cn } from '@management-platform/ui/lib/utils';

export function StudioNavigation() {
  const { user } = useRouteContext({ from: '/studio' });
  const { workspaceId, applicationId } = useParams({ strict: false });
  const { setOpenMobile, state, isMobile } = useSidebar();
  const compact = state === 'collapsed' && !isMobile;
  const query = useQuery({ queryKey: ['applications', user.id], queryFn: () => listApplications(), refetchInterval: 15000 });
  const selectedWorkspace = workspaceId ?? query.data?.find((application) => application.id === applicationId)?.workspaceId;
  const applications =
    query.data
      ?.filter((application) => !selectedWorkspace || application.workspaceId === selectedWorkspace)
      .sort((a, b) => a.name.localeCompare(b.name)) ?? [];

  return (
    <nav aria-label="Application navigation">
      <SidebarMenu>
        {query.isPending ? (
          <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
            Loading applications…
          </p>
        ) : query.isError ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">
            Unable to load applications.
            <Button variant="link" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </div>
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
        ) : compact ? null : (
          <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">No applications in this workspace yet.</p>
        )}
      </SidebarMenu>
    </nav>
  );
}
