import { Link, useLocation } from '@tanstack/react-router';

import type { ReactNode } from 'react';

import { LayoutGrid, Layers, ArrowLeft } from 'lucide-react';

import { Button } from '@management-platform/ui/components/button';

import { BrandMark } from '@management-platform/ui/components/brand-mark';

import { Tooltip, TooltipContent, TooltipTrigger } from '@management-platform/ui/components/tooltip';

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  useSidebar,
  SidebarTrigger,
} from '@management-platform/ui/components/sidebar';

import { StudioNavigation } from './navigation';

import { WorkspaceSwitcher } from './workspace-switcher';

import { WorkspaceHeading } from './workspace-heading';

import { UserMenu } from './user-menu';

export function StudioChrome({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { state, isMobile } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;

  return (
    <>
      <Sidebar collapsible="icon" className="border-r-0">
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-16 shrink-0 flex-col items-center border-r border-border/60 bg-card py-6" aria-label="Studio tools">
            <WorkspaceSwitcher>
              <Button variant="ghost" size="icon" className="size-10 rounded-xl" aria-label="Switch workspace">
                <BrandMark className="size-9 rounded-xl" />
              </Button>
            </WorkspaceSwitcher>
            <div className="min-h-0 w-full flex-1 overflow-y-auto px-3">
              <nav aria-label="Studio navigation" className="mt-10 flex flex-col gap-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={pathname.includes('/applications') ? 'secondary' : 'ghost'}
                      size="icon"
                      className="size-10 rounded-xl"
                      asChild
                    >
                      <Link to="/studio/applications" aria-label="All applications">
                        <LayoutGrid className="size-5" />
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">All applications</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={pathname.includes('/workspaces') ? 'secondary' : 'ghost'}
                      size="icon"
                      className="size-10 rounded-xl"
                      asChild
                    >
                      <Link to="/studio/workspaces" aria-label="Manage workspaces">
                        <Layers className="size-5" />
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="right">Manage workspaces</TooltipContent>
                </Tooltip>
              </nav>
              {collapsed ? (
                <div className="mt-5 border-t pt-4">
                  <StudioNavigation />
                </div>
              ) : null}
            </div>
            <div className="mt-auto flex flex-col items-center gap-5 pt-5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="icon" className="rounded-xl">
                    <Link to="/" aria-label="Back to landing">
                      <ArrowLeft className="size-4" />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">Back to landing</TooltipContent>
              </Tooltip>
              <UserMenu />
            </div>
          </aside>
          {!collapsed ? (
            <div className="flex min-w-0 flex-1 flex-col rounded-r-2xl border-r border-border/50 bg-card">
              <SidebarHeader className="px-3 pt-5 pb-3">
                <WorkspaceHeading />
              </SidebarHeader>
              <SidebarContent className="px-2">
                <SidebarGroup>
                  <SidebarGroupLabel className="mb-2 px-3 text-sm font-semibold text-foreground">Applications</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <StudioNavigation />
                  </SidebarGroupContent>
                </SidebarGroup>
              </SidebarContent>
            </div>
          ) : null}
        </div>
      </Sidebar>
      <SidebarInset className="min-w-0 bg-stone-100/70 dark:bg-background">
        <header className="flex h-20 shrink-0 items-center gap-3 px-6 md:px-10">
          <SidebarTrigger className="rounded-lg" />
          <span className="text-xs font-medium text-muted-foreground">Studio</span>
          <span className="text-xs text-muted-foreground/40">/</span>
          <span className="text-xs font-medium">{pathname.includes('/workspaces') ? 'Workspaces' : 'Applications'}</span>
        </header>
        {children}
      </SidebarInset>
    </>
  );
}
