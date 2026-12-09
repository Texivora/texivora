import { Button } from '@texivora/ui/components/button';
import { SidebarTrigger } from '@texivora/ui/components/sidebar';
import { Search } from 'lucide-react';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { useWorkspace } from '../../-hooks/workspace';
import { studioKeys } from '../../-utils/keybindings';
import { Shortcut } from '../../projects/-components/editor/shortcut';
import { StudioTabs } from '../tabs/bar';
import { useStudioTabs } from '../tabs/state';

type HeaderSlot =
  | 'sidebar'
  | 'heading'
  | 'views'
  | 'type'
  | 'save'
  | 'actions'
  | 'layers';

const HeaderContext = createContext<{
  slots: Partial<Record<HeaderSlot, HTMLElement | null>>;
  setLayers?: (element: HTMLDivElement | null) => void;
}>({ slots: {} });

export function StudioHeaderProvider({ children }: { children: ReactNode }) {
  const [sidebar, setSidebar] = useState<HTMLElement | null>(null);
  const [heading, setHeading] = useState<HTMLElement | null>(null);
  const [views, setViews] = useState<HTMLElement | null>(null);
  const [type, setType] = useState<HTMLElement | null>(null);
  const [save, setSave] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [layers, setLayers] = useState<HTMLElement | null>(null);
  const { applicationId } = useWorkspace();
  const tabs = useStudioTabs();

  return (
    <HeaderContext
      value={{
        slots: { sidebar, heading, views, type, save, actions, layers },
        setLayers,
      }}
    >
      {tabs.tabs.length > 0 && (
        <header
          data-slot='page-header'
          aria-label='Studio header'
          className='flex h-12 min-w-0 shrink-0 items-center gap-1 border-b bg-card px-2'
        >
          {applicationId ? (
            <div ref={setSidebar} className='flex shrink-0 items-center' />
          ) : (
            <SidebarTrigger className='shrink-0 cursor-pointer' />
          )}
          <StudioTabs />
          <div
            ref={setHeading}
            className='hidden min-w-0 max-w-44 shrink-0 items-center empty:hidden md:flex'
          />
          <Button
            type='button'
            variant='outline'
            size='sm'
            aria-label='Search Studio'
            title='Search Studio'
            className='h-8 min-w-8 shrink-0 cursor-pointer justify-start bg-muted/40 px-2 text-muted-foreground md:w-48 lg:w-56'
            onClick={() => tabs.setCommandOpen(true)}
          >
            <Search />
            <span className='hidden md:inline'>Search Studio…</span>
            <span className='ml-auto hidden md:inline-flex'>
              <Shortcut hotkey={studioKeys.search} />
            </span>
          </Button>
          <div
            ref={setViews}
            className='flex shrink-0 items-center gap-1 empty:hidden'
          />
          <div
            ref={setType}
            className='flex shrink-0 items-center empty:hidden'
          />
          <div
            ref={setSave}
            className='flex shrink-0 items-center gap-1 empty:hidden'
          />
          <div
            ref={setActions}
            className='flex shrink-0 items-center gap-1 empty:hidden'
          />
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
