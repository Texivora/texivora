import { useParams } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { SidebarTrigger } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import { Search } from 'lucide-react';
import { type ReactNode, type Ref, useContext, useState } from 'react';
import { useWorkspace } from '../../-hooks/workspace';
import { studioKeys } from '../../-utils/keybindings';
import { Shortcut } from '../../projects/-components/editor/shortcut';
import { headerLoading } from '../../projects/-components/header-loading';
import {
  ProjectBarActions,
  ProjectSidebarToggle,
} from '../../projects/-components/project-bar';
import { StudioPlaceholder } from '../plugins/studio-placeholder';
import { StudioTabs } from '../tabs/bar';
import { useStudioTabs } from '../tabs/state';
import { HeaderContext } from './header-context';

export function StudioHeaderProvider({ children }: { children: ReactNode }) {
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [views, setViews] = useState<HTMLElement | null>(null);
  const [save, setSave] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [layers, setLayers] = useState<HTMLElement | null>(null);
  const [filled, setFilled] = useState(false);
  const { applicationId } = useWorkspace();
  const { projectId } = useParams({ strict: false });
  // Outside a project, no screen fills them.
  const shown = filled || !projectId;
  const tabs = useStudioTabs();

  return (
    <HeaderContext
      value={{
        slots: { heading, page, views, save, actions, layers },
        setLayers,
        setFilled,
      }}
    >
      {tabs.tabs.length > 0 && (
        <header
          data-slot='page-header'
          aria-label='Studio header'
          className='@container/studio-header flex min-w-0 shrink-0 flex-col border-b bg-card'
        >
          {/* Studio-wide: open tabs and search. */}
          <div className='flex h-12 min-w-0 items-center gap-1 px-2'>
            {!applicationId && (
              <SidebarTrigger className='shrink-0 cursor-pointer' />
            )}
            <StudioTabs />
            {/* Pages outside a project title themselves here. */}
            {!applicationId && (
              <div
                ref={setHeading}
                className='hidden min-w-0 max-w-44 shrink items-center empty:hidden md:flex'
              />
            )}
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-label='Search Studio'
              title='Search Studio'
              className='h-8 min-w-8 shrink-0 cursor-pointer justify-start bg-muted/40 px-2 text-muted-foreground lg:w-56'
              onClick={() => tabs.setCommandOpen(true)}
            >
              <Search />
              {/* Smaller headers keep only the icon. */}
              <span className='hidden lg:inline'>Search Studio…</span>
              <span className='ml-auto hidden lg:inline-flex'>
                <Shortcut hotkey={studioKeys.search} />
              </span>
            </Button>
            <StudioPlaceholder name='header' />
            {/* Outside a project, page actions such as New project. */}
            {!applicationId && (
              <div
                ref={setActions}
                className='flex shrink-0 items-center gap-1 empty:hidden'
              />
            )}
          </div>
          {/* What the open page of a project can do, in a second bar. */}
          {applicationId && (
            <div
              role='toolbar'
              aria-label='Project bar'
              className='flex min-h-11 min-w-0 flex-wrap items-center gap-1 border-t px-2 py-1'
            >
              {projectId && <ProjectSidebarToggle />}
              <ProjectBarPart
                ref={setHeading}
                name='heading'
                filled={shown}
                className='flex min-w-0 max-w-full shrink-0 flex-wrap items-center empty:hidden'
              />
              {/* Its own search and buttons; on a line below when it is narrow. */}
              <ProjectBarPart
                ref={setPage}
                name='page'
                filled={shown}
                className='order-last flex min-w-0 flex-1 items-center not-empty:basis-72 @2xl/studio-header:order-none'
              />
              <ProjectBarPart
                ref={setViews}
                name='views'
                filled={shown}
                className='flex shrink-0 items-center gap-1 empty:hidden'
              />
              <ProjectBarPart
                ref={setSave}
                name='save'
                filled={shown}
                className='flex shrink-0 items-center gap-1 empty:hidden'
              />
              <div className='ml-auto flex shrink-0 items-center gap-1 empty:hidden'>
                {projectId && <ProjectBarActions />}
              </div>
            </div>
          )}
        </header>
      )}
      {children}
    </HeaderContext>
  );
}

/**
 * A part of the project bar that the screen fills. The page from the server
 * and the first screen to open have not done that yet, so until then it shows
 * what the screen has while it loads.
 */
function ProjectBarPart({
  ref,
  name,
  filled,
  className,
}: {
  ref: Ref<HTMLDivElement>;
  name: keyof typeof headerLoading;
  filled: boolean;
  className: string;
}) {
  const Loading = headerLoading[name];

  return (
    <>
      <div ref={ref} className={cn(className, !filled && 'empty:hidden')} />
      {!filled && (
        <div
          className={cn(
            className,
            'hidden',
            // The page's part keeps the space between the others.
            name === 'page' ? '[:empty+&]:flex' : '[:empty+&]:not-empty:flex',
          )}
        >
          <Loading />
        </div>
      )}
    </>
  );
}

export function StudioLayersTarget() {
  const { setLayers } = useContext(HeaderContext);

  return <div ref={setLayers} className='min-w-0' />;
}
