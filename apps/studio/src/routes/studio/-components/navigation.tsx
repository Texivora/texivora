import { Link, useLocation } from '@tanstack/react-router';

import { Boxes, Building2 } from 'lucide-react';

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@management-platform/ui/components/sidebar';

export function StudioNavigation() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { setOpenMobile } = useSidebar();

  return (
    <nav aria-label="Main navigation">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton asChild isActive={pathname === '/studio' || pathname === '/studio/'}>
            <Link to="/studio" search={(previous) => ({ workspace: previous.workspace })} onClick={() => setOpenMobile(false)}>
              <Boxes />
              <span>Applications</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
        <SidebarMenuItem>
          <SidebarMenuButton asChild isActive={pathname === '/studio/workspaces'}>
            <Link to="/studio/workspaces" search={(previous) => ({ workspace: previous.workspace })} onClick={() => setOpenMobile(false)}>
              <Building2 />
              <span>Workspaces</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </nav>
  );
}
