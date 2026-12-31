import { Link, useLocation } from '@tanstack/react-router';
import { Icon } from '@texivora/base-ui-plugin';
import { useContributions } from '@texivora/plugin-sdk-react';
import { studio } from '@texivora/studio-plugin';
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
import { cn } from '@texivora/ui/lib/utils';
import type { ReactNode } from 'react';
import { useMobileBuilder } from '../../-hooks/mobile-builder';
import { useInstallWarning } from '../../-hooks/plugin-installs';
import {
  useProjectSidebar,
  useProjectSidebarMotion,
} from '../../-hooks/project-sidebar';
import { useWorkspace } from '../../-hooks/workspace';
import { SettingsOutlet } from '../../-settings/outlet';
import { DesktopOnly } from '../../projects/-components/editor/desktop-only';
import { ProjectFlyout } from '../navigation/flyout';
import { StudioNavigation } from '../navigation/projects';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { WorkspaceHeading } from '../navigation/workspace-heading';
import { WorkspaceSwitcher } from '../navigation/workspace-switcher';
import { StudioPlaceholder } from '../plugins/studio-placeholder';
import { StudioCommand } from '../tabs/picker';
import { useStudioTabs } from '../tabs/state';
import { StudioHeaderProvider } from './header';
import { PageBoundary } from './page-boundary';
import { UserMenu } from './user-menu';

export function StudioChrome({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { state, isMobile } = useSidebar();
  const tabs = useStudioTabs();
  const { selected, applicationId } = useWorkspace();
  const projectSidebar = useProjectSidebar();
  const sidebarMotion = useProjectSidebarMotion();
  const mobileBuilder = useMobileBuilder();
  const screens = useContributions(studio, 'navigation').toSorted(
    (one, other) => one.value.label.localeCompare(other.value.label),
  );
  useInstallWarning();
  const collapsed =
    Boolean(applicationId) || (state === 'collapsed' && !isMobile);

  if (mobileBuilder) {
    return <DesktopOnly />;
  }

  return (
    <>
      <Sidebar
        collapsible={applicationId ? 'none' : 'icon'}
        data-collapsible={applicationId ? 'icon' : undefined}
        className={cn('border-r-0', {
          'group peer fixed inset-y-0 left-0 z-20 h-dvh w-16':
            Boolean(applicationId),
        })}
      >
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
                {screens.map(({ id, value }) => (
                  <Tooltip key={id}>
                    <TooltipTrigger asChild>
                      <Button
                        variant={
                          pathname === value.href ||
                          (!applicationId &&
                            pathname.startsWith(`${value.href}/`))
                            ? 'secondary'
                            : 'ghost'
                        }
                        size='icon'
                        className='size-10 rounded-xl'
                        asChild
                      >
                        <Link to={value.href} aria-label={value.label}>
                          <Icon
                            name={value.icon}
                            css={{ root: 'width: 1.25rem; height: 1.25rem;' }}
                          />
                        </Link>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side='right'>{value.label}</TooltipContent>
                  </Tooltip>
                ))}
              </nav>
              {collapsed ? (
                <div className='mt-5 border-t pt-4'>
                  <StudioNavigation />
                </div>
              ) : null}
            </div>
            <div className='mt-auto flex flex-col items-center gap-5 pt-5'>
              <StudioPlaceholder name='rail' />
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
      <ProjectFlyout />
      {/* An open project's sidebar runs the full height beside the header and
          content, which make room for it. */}
      <SidebarInset
        className={cn(
          'h-dvh min-w-0 overflow-clip bg-stone-100/70 [--studio-rail-width:4rem] [--project-sidebar-width:18rem] sm:[--project-sidebar-width:20rem] dark:bg-background',
          applicationId && 'ml-16',
          applicationId &&
            sidebarMotion &&
            'transition-[padding-left] duration-150 ease-out motion-reduce:transition-none',
          applicationId && projectSidebar && 'pl-(--project-sidebar-width)',
        )}
      >
        <StudioHeaderProvider>
          <StudioCommand />
          <PageBoundary>
            <SettingsOutlet />
          </PageBoundary>
          <div
            id='studio-tab-panel'
            role={tabs.tabs.length ? 'tabpanel' : undefined}
            aria-labelledby={
              tabs.currentId ? `studio-tab-${tabs.currentId}` : undefined
            }
            className={cn(
              'min-h-0 flex-1',
              pathname.includes('/pages/') ? 'overflow-clip' : 'overflow-auto',
            )}
          >
            {children}
          </div>
        </StudioHeaderProvider>
      </SidebarInset>
    </>
  );
}
