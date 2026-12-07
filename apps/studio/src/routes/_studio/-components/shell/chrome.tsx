import { Link, useLocation } from '@tanstack/react-router';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  useSidebar,
} from '@texivora/ui/components/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { ArrowLeft, Layers, LayoutGrid } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { websiteUrl } from '../../../../lib/website';
import { useWorkspace } from '../../-hooks/workspace';
import { StudioNavigation } from '../navigation/projects';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { WorkspaceHeading } from '../navigation/workspace-heading';
import { WorkspaceSwitcher } from '../navigation/workspace-switcher';
import { UserMenu } from './user-menu';

export function StudioChrome({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { state, isMobile, setOpen } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  const { selected, applicationId } = useWorkspace();

  const previousProject = useRef<string | undefined | null>(null);

  useEffect(() => {
    if (previousProject.current === applicationId) {
      return;
    }

    previousProject.current = applicationId;
    setOpen(!applicationId);
  }, [applicationId, setOpen]);

  return (
    <>
      <Sidebar collapsible='icon' className='border-r-0'>
        <div className='flex min-h-0 flex-1'>
          <aside
            className='flex w-16 shrink-0 flex-col items-center border-r border-border/60 bg-card py-6'
            aria-label='Studio tools'
          >
            <WorkspaceSwitcher>
              <Button
                variant='ghost'
                size='icon'
                className='size-10 rounded-xl'
                aria-label='Switch workspace'
              >
                {selected ? (
                  <WorkspaceAvatar
                    name={selected.name}
                    imageUrl={selected.imageUrl}
                    className='size-9 rounded-xl'
                  />
                ) : (
                  <BrandMark className='size-9 rounded-xl' />
                )}
              </Button>
            </WorkspaceSwitcher>
            <div className='min-h-0 w-full flex-1 overflow-y-auto px-3'>
              <nav
                aria-label='Studio navigation'
                className='mt-10 flex flex-col gap-3'
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={
                        pathname.includes('/projects') ? 'secondary' : 'ghost'
                      }
                      size='icon'
                      className='size-10 rounded-xl'
                      asChild
                    >
                      <Link to='/projects' aria-label='All projects'>
                        <LayoutGrid className='size-5' />
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side='right'>All projects</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant={
                        pathname.includes('/workspaces') ? 'secondary' : 'ghost'
                      }
                      size='icon'
                      className='size-10 rounded-xl'
                      asChild
                    >
                      <Link to='/workspaces' aria-label='Manage workspaces'>
                        <Layers className='size-5' />
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side='right'>
                    Manage workspaces
                  </TooltipContent>
                </Tooltip>
              </nav>
              {collapsed ? (
                <div className='mt-5 border-t pt-4'>
                  <StudioNavigation />
                </div>
              ) : null}
            </div>
            <div className='mt-auto flex flex-col items-center gap-5 pt-5'>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    asChild
                    variant='ghost'
                    size='icon'
                    className='rounded-xl'
                  >
                    <a href={websiteUrl} aria-label='Back to website'>
                      <ArrowLeft className='size-4' />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent side='right'>Back to website</TooltipContent>
              </Tooltip>
              <UserMenu />
            </div>
          </aside>
          {!collapsed && (
            <div className='flex min-w-0 flex-1 flex-col rounded-r-2xl border-r border-border/50 bg-card'>
              <SidebarHeader className='px-3 pt-5 pb-3'>
                <WorkspaceHeading />
              </SidebarHeader>
              <SidebarContent>
                <StudioNavigation />
              </SidebarContent>
            </div>
          )}
        </div>
      </Sidebar>
      <SidebarInset className='min-w-0 bg-stone-100/70 dark:bg-background'>
        {children}
      </SidebarInset>
    </>
  );
}
