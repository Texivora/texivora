import { useNavigate, useRouteContext } from '@tanstack/react-router';

import { useQueryClient } from '@tanstack/react-query';

import type { ReactNode } from 'react';

import { LogOut } from 'lucide-react';

import { Avatar, AvatarFallback } from '@management-platform/ui/components/avatar';

import { Button } from '@management-platform/ui/components/button';

import { Separator } from '@management-platform/ui/components/separator';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@management-platform/ui/components/sidebar';

import { authClient } from '../../../lib/auth-client';

import { StudioNavigation } from './navigation';

import { WorkspaceSwitcher } from './workspace-switcher';

export function StudioFrame({ children }: { children: ReactNode }) {
  const { user } = useRouteContext({ from: '/studio' });
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    const result = await authClient.signOut();

    if (!result.error) {
      queryClient.clear();
      await navigate({ to: '/login' });
    }
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="border-b p-4">
          <WorkspaceSwitcher />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Applications</SidebarGroupLabel>
            <SidebarGroupContent>
              <StudioNavigation />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="border-t p-4">
          <div className="flex items-center gap-3">
            <Avatar>
              <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => void signOut()}>
              <LogOut />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset className="bg-background">
        <header className="flex h-16 items-center gap-3 border-b px-6">
          <SidebarTrigger />
          <Separator orientation="vertical" className="h-4" />
          <span className="text-sm font-medium">Studio</span>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
