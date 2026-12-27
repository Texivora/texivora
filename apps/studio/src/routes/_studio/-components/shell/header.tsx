import { Button } from '@texivora/ui/components/button';
import { SidebarTrigger } from '@texivora/ui/components/sidebar';
import { Search } from 'lucide-react';
import { type ReactNode, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspace } from '../../-hooks/workspace';
import { studioKeys } from '../../-utils/keybindings';
import { Shortcut } from '../../projects/-components/editor/shortcut';
import { StudioTabs } from '../tabs/bar';
import { useStudioTabs } from '../tabs/state';
import { HeaderContext, type HeaderSlot } from './header-context';
import { Notifications } from './notifications';

export function StudioHeaderProvider({ children }: { children: ReactNode }) {
  const [sidebar, setSidebar] = useState<HTMLElement | null>(null);
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [views, setViews] = useState<HTMLElement | null>(null);
  const [save, setSave] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [layers, setLayers] = useState<HTMLElement | null>(null);
  const { applicationId } = useWorkspace();
  const tabs = useStudioTabs();

  return (
    <HeaderContext
      value={{
        slots: { sidebar, heading, page, views, save, actions, layers },
        setLayers,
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
            <Notifications />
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
              <div ref={setSidebar} className='flex shrink-0 items-center' />
              <div
                ref={setHeading}
                className='flex min-w-0 max-w-full shrink-0 flex-wrap items-center empty:hidden'
              />
              {/* Its own search and buttons; on a line below when it is narrow. */}
              <div
                ref={setPage}
                className='order-last flex min-w-0 flex-1 items-center not-empty:basis-72 @2xl/studio-header:order-none'
              />
              <div
                ref={setViews}
                className='flex shrink-0 items-center gap-1 empty:hidden'
              />
              <div
                ref={setSave}
                className='flex shrink-0 items-center gap-1 empty:hidden'
              />
              <div
                ref={setActions}
                className='ml-auto flex shrink-0 items-center gap-1 empty:hidden'
              />
            </div>
          )}
        </header>
      )}
      {children}
    </HeaderContext>
  );
}

export function StudioHeaderSlot({
  name,
  children,
}: {
  name: HeaderSlot;
  children: ReactNode;
}) {
  const { slots } = useContext(HeaderContext);
  const target = slots[name];

  return target ? createPortal(children, target) : null;
}

export function StudioLayersTarget() {
  const { setLayers } = useContext(HeaderContext);

  return <div ref={setLayers} className='min-w-0' />;
}
