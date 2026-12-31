import { Link, useParams } from '@tanstack/react-router';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import { SidebarProvider } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useMemo,
  useState,
} from 'react';
import { turnPluginsOn, usePluginOff } from '../../../../lib/plugins-off';
import { studioLayout } from '../../../../plugins/studio-layout';
import {
  attemptsText,
  ReinstallButton,
} from '../../../-components/plugin-problem';
import { useProjectSidebar } from '../../-hooks/project-sidebar';
import { ProjectSidebarToggle } from '../../projects/-components/project-bar';
import { HeaderContext, type HeaderSlot } from './header-context';
import { PageBoundary } from './page-boundary';

type Slots = Partial<Record<HeaderSlot, HTMLElement | null>>;

const places = ['heading', 'page', 'views', 'save', 'actions'] as const;

/** Where the page puts some of its controls, which it needs as well. */
function Place({
  name,
  setSlots,
}: {
  name: HeaderSlot;
  setSlots: Dispatch<SetStateAction<Slots>>;
}) {
  const ref = useCallback(
    (element: HTMLElement | null) =>
      setSlots((others) => ({ ...others, [name]: element })),
    [name, setSlots],
  );

  return (
    <div
      ref={ref}
      className='flex min-w-0 flex-wrap items-center gap-1 empty:hidden'
    />
  );
}

/**
 * Studio without its layout plugin, so that people can go on with the page they
 * are on. It draws nothing of a plugin, as that could fail as well.
 */
export function PlainLayout({ children }: { children: ReactNode }) {
  const problem = usePluginOff(studioLayout)?.problem;

  const { projectId } = useParams({ strict: false });
  const hasSidebar = useProjectSidebar() && Boolean(projectId);
  const [slots, setSlots] = useState<Slots>({});
  // The same one each time, as React gives a new one the element again.
  const setLayers = useCallback(
    (layers: HTMLElement | null) =>
      setSlots((others) => ({ ...others, layers })),
    [],
  );
  const context = useMemo(() => ({ slots, setLayers }), [slots, setLayers]);

  return (
    <SidebarProvider open={false}>
      <div className='flex h-dvh min-w-0 flex-1 flex-col'>
        <header className='flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2 text-sm'>
          <Link to='/projects' aria-label='Projects'>
            <BrandMark className='size-8 rounded-lg' />
          </Link>
          <p role='status' className='min-w-0 flex-1'>
            {studioLayout.name} was turned off
            {problem && (
              <span className='text-muted-foreground'>
                {' · '}
                {attemptsText(problem.attempts)}
              </span>
            )}
          </p>
          <Button size='sm' variant='outline' asChild>
            <Link to='/recovery'>Details</Link>
          </Button>
          {problem ? (
            <ReinstallButton name={studioLayout.name} />
          ) : (
            <Button
              size='sm'
              onClick={() => turnPluginsOn([studioLayout.name])}
            >
              Turn on
            </Button>
          )}
        </header>
        <HeaderContext value={context}>
          <div className='flex flex-wrap items-center gap-2 border-b bg-card px-4 py-1.5'>
            {projectId && <ProjectSidebarToggle />}
            {places.map((name) => (
              <Place key={name} name={name} setSlots={setSlots} />
            ))}
          </div>
          {/* Contained, so that the sidebar of a project is below the bars. */}
          <div
            className={cn(
              'min-h-0 flex-1 contain-layout [--project-sidebar-width:18rem] [--studio-rail-width:0px]',
              hasSidebar && 'pl-(--project-sidebar-width)',
            )}
          >
            <main className='h-full overflow-auto'>
              <PageBoundary>{children}</PageBoundary>
            </main>
          </div>
        </HeaderContext>
      </div>
    </SidebarProvider>
  );
}
