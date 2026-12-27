import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  retainSearchParams,
  useLocation,
  useNavigate,
  useParams,
} from '@tanstack/react-router';
import {
  type BaseSizeClass,
  baseSizeClass,
  isAppPart,
  roleAllows,
  type SizeClass,
  sizeClass,
  sizeClassOrder,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  ExternalLink,
  FilePlus,
  Monitor,
  Moon,
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Share2,
  Smartphone,
  Sun,
  Tablet,
} from 'lucide-react';
import { DndProvider } from 'react-dnd';
import { MultiBackend } from 'react-dnd-multi-backend';
import { z } from 'zod';
import { StudioHeaderSlot } from '../../-components/shell/header';
import {
  setProjectSidebar,
  useProjectSidebar,
  useProjectSidebarMotion,
} from '../../-hooks/project-sidebar';
import { SettingsLink } from '../../-settings/link';
import { hasOpenDialog, studioKeys } from '../../-utils/keybindings';
import { applicationQueryOptions, loadStudioData } from '../../-utils/queries';
import { SharingDialog } from '../../applications/-components/sharing-dialog';
import { canvasBackends } from '../-components/editor/canvas/backends';
import {
  ProjectCanvasTheme,
  useCanvasTheme,
} from '../-components/editor/canvas/theme';
import { PageCreation } from '../-components/editor/page-creation';
import { AddPart } from '../-components/parts/add-part';
import { PartDialogs } from '../-components/parts/part-dialogs';
import { PublishPopover } from '../-components/publish/publish-popover';
import { useSplit } from '../-components/split/state';
import { SplitView } from '../-components/split/view';
import { ProjectTools } from '../-components/tools';
import {
  projectIcon,
  projectSummary,
  selectedApp,
  selectedWebApp,
} from '../-utils/parts';
import { projectScreen } from '../-utils/screens';
import { sizeClassLabels } from '../-utils/size-preview';
import { decodePane, noSplit, splitKeys, splitSearch } from '../-utils/split';

const sizeClassIcons = {
  compact: Smartphone,
  medium: Tablet,
  expanded: Monitor,
} as const satisfies Record<SizeClass, unknown>;

const searchSchema = z.object({
  panel: z
    .enum([
      'sharing',
      'new-page',
      'publish',
      'add-part',
      'rename-part',
      'archive-part',
    ])
    .optional()
    .catch(undefined),
  // The part a rename or archive dialog acts on.
  part: z.string().optional().catch(undefined),
  // The color scheme canvases show; the site's own when unset.
  scheme: z.enum(['light', 'dark']).optional().catch(undefined),
  // The size class canvases show; each app's base when unset.
  size: sizeClass.optional().catch(undefined),
  ...splitSearch.shape,
});

export const Route = createFileRoute('/_studio/projects/$projectId')({
  validateSearch: searchSchema,
  // A split stays open while moving around the project.
  search: {
    middlewares: [retainSearchParams([...splitKeys, 'scheme', 'size'])],
  },
  beforeLoad: ({ context, params, search }) => {
    const project = context.queryClient
      .getQueryData<{ id: string; parts: { id: string }[] }[]>(
        applicationQueryOptions().queryKey,
      )
      ?.find((item) => item.id === params.projectId);
    const foreign = search.panes?.some((value) => {
      const pane = decodePane(value);

      return (
        pane?.kind !== undefined &&
        pane.kind !== 'theme' &&
        pane.kind !== 'variable' &&
        !project?.parts.some((part) => part.id === pane.part)
      );
    });

    // A split kept from another project names apps this one lacks.
    if (project && foreign) {
      throw redirect({
        to: '.',
        search: (previous) => ({ ...previous, ...noSplit }),
        replace: true,
      });
    }
  },
  loader: async ({ context, params, location }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );
    const app = project && selectedApp(project.parts);

    if (
      location.pathname.replace(/\/$/, '') ===
        `/projects/${params.projectId}` &&
      project &&
      app &&
      roleAllows(project.role, 'design')
    ) {
      // The app route opens the app at its first page.
      throw redirect({
        to: '/projects/$projectId/apps/$partId',
        params: { projectId: project.id, partId: app.id },
        search: true,
        replace: true,
      });
    }

    return data;
  },
  component: Project,
});

/** Shows every canvas in the project in the other color scheme. */
function CanvasSchemeToggle() {
  const { scheme } = useCanvasTheme();
  const next = scheme === 'dark' ? 'light' : 'dark';

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant='ghost' size='icon-sm' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, scheme: next })}
            aria-label={`Show ${next} colors`}
            className='cursor-pointer'
          >
            {scheme === 'dark' ? <Moon /> : <Sun />}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        Canvases show {scheme} colors. Click for {next}.
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Shows an app's canvases in another size class. The class the app is
 * designed in is marked, and choosing it clears the choice.
 */
function CanvasSizeSwitcher({ base }: { base: BaseSizeClass }) {
  const { size } = Route.useSearch();
  const navigate = useNavigate();
  const shown = size ?? base;
  const ShownIcon = sizeClassIcons[shown];

  function choose(next: string) {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        size: next === base ? undefined : sizeClass.parse(next),
      }),
    });
  }

  function label(item: SizeClass) {
    return `${sizeClassLabels[item]}${item === base ? ' (designed for)' : ''}`;
  }

  return (
    <>
      <SegmentedControl
        aria-label='Size class'
        value={shown}
        onValueChange={choose}
        className='hidden @3xl/studio-header:flex'
      >
        {sizeClassOrder(base).map((item) => {
          const Icon = sizeClassIcons[item];

          return (
            <Tooltip key={item}>
              <TooltipTrigger asChild>
                <SegmentedControlItem value={item} aria-label={label(item)}>
                  <Icon />
                </SegmentedControlItem>
              </TooltipTrigger>
              <TooltipContent>{label(item)}</TooltipContent>
            </Tooltip>
          );
        })}
      </SegmentedControl>
      {/* Smaller headers keep only the shown class's icon. */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            aria-label={`Size class: ${sizeClassLabels[shown]}`}
            className='cursor-pointer @3xl/studio-header:hidden'
          >
            <ShownIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuRadioGroup value={shown} onValueChange={choose}>
            {sizeClassOrder(base).map((item) => {
              const Icon = sizeClassIcons[item];

              return (
                <DropdownMenuRadioItem key={item} value={item}>
                  <Icon />
                  {label(item)}
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function Project() {
  const { projectId } = Route.useParams();
  // The header acts on the open app, or the first app outside one.
  const { partId } = useParams({ strict: false });
  const { panel } = Route.useSearch();
  const navigate = useNavigate();
  const initialData = Route.useLoaderData();
  const settingsOpen = useLocation({
    select: (location) => location.search.settings !== undefined,
  });
  const screen = useLocation({
    select: (location) => projectScreen(location.pathname),
  });
  // Every screen fills the project's content area itself, except its overview
  // and those that open over it.
  const contentOpen =
    screen !== undefined &&
    ['canvas', 'app', 'theme', 'assets', 'plugins', 'data', 'drafts'].includes(
      screen,
    );
  const { zones } = useSplit(projectId);
  // The bar has only what the screen can use. Pages and the theme beside
  // another screen are drawn as the canvas is.
  const showsCanvas =
    screen === 'canvas' ||
    !!zones?.some((zone) => zone?.kind === 'page' || zone?.kind === 'theme');
  const showsPublished =
    screen !== undefined && ['canvas', 'app', 'theme', 'data'].includes(screen);
  const query = useQuery({
    ...applicationQueryOptions(),
    initialData: initialData.applications,
  });
  const project = query.data.find((item) => item.id === projectId);
  // Designers edit pages and publish; only owners share and change the
  // project's parts and settings.
  const canDesign = project ? roleAllows(project.role, 'design') : false;
  const canManage = project ? roleAllows(project.role, 'manage') : false;
  const canShare = project ? roleAllows(project.role, 'share') : false;
  const app = project && selectedApp(project.parts, partId);
  const web = project && selectedWebApp(project.parts, partId);

  const sidebarVisible = useProjectSidebar();
  const sidebarMotion = useProjectSidebarMotion();

  function toggleSidebar() {
    if (!hasOpenDialog()) {
      setProjectSidebar(projectId, !sidebarVisible);
    }
  }

  useHotkey(studioKeys.sidebar, toggleSidebar, {
    ignoreInputs: false,
    preventDefault: true,
  });
  useHotkey(
    studioKeys.publish,
    () => {
      if (canDesign && web && !hasOpenDialog()) {
        void navigate({
          to: '.',
          search: (previous) => ({ ...previous, panel: 'publish' }),
        });
      }
    },
    { ignoreInputs: false, preventDefault: true },
  );
  useHotkey(
    studioKeys.share,
    () => {
      if (canShare && !hasOpenDialog()) {
        void navigate({
          to: '.',
          search: (previous) => ({ ...previous, panel: 'sharing' }),
        });
      }
    },
    { ignoreInputs: false, preventDefault: true },
  );

  if (query.isError) {
    return (
      <div role='alert' className='p-6'>
        Unable to refresh this project.{' '}
        <Button onClick={() => void query.refetch()}>Retry</Button>
      </div>
    );
  }

  if (!project) {
    return (
      <div className='p-6'>
        <h1>Project unavailable</h1>
        <p>This project is unavailable or you do not have access.</p>
        <Link to='/projects'>View projects</Link>
      </div>
    );
  }

  const Icon = projectIcon(project.parts);

  return (
    // Every canvas in the project, in any pane, shares one drag and drop context.
    <DndProvider backend={MultiBackend} options={canvasBackends}>
      <ProjectCanvasTheme>
        <section className='h-full min-h-0 min-w-0 overflow-hidden'>
          {!sidebarVisible && <h1 className='sr-only'>{project.name}</h1>}
          <aside
            aria-hidden={!sidebarVisible}
            inert={!sidebarVisible}
            className={cn(
              'fixed inset-y-0 left-16 z-10 w-(--project-sidebar-width) overflow-y-auto border-r bg-card p-4 pt-6',
              sidebarMotion &&
                'transition-[translate,opacity] duration-150 ease-out motion-reduce:transition-none',
              !sidebarVisible &&
                'pointer-events-none -translate-x-full opacity-0',
            )}
            aria-label='Project tools'
          >
            <ProjectTools project={project} />
          </aside>
          <StudioHeaderSlot name='sidebar'>
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label='Toggle project sidebar'
              aria-pressed={sidebarVisible}
              className='cursor-pointer'
              onClick={toggleSidebar}
            >
              <PanelLeft />
            </Button>
          </StudioHeaderSlot>
          <StudioHeaderSlot name='actions'>
            {showsCanvas && partId && app && isAppPart(app.kind) && (
              <CanvasSizeSwitcher base={baseSizeClass(app.kind)} />
            )}
            {showsCanvas && <CanvasSchemeToggle />}
            {screen === 'canvas' && canDesign && app && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant='ghost' size='icon-sm' asChild>
                    <Link
                      to='.'
                      search={(previous) => ({
                        ...previous,
                        panel: 'new-page',
                      })}
                      aria-label='New page'
                      className='cursor-pointer'
                    >
                      <FilePlus className='size-4' />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>New page in {app.name}</TooltipContent>
              </Tooltip>
            )}
            {/* Its key opens it from every screen. */}
            {canDesign && web && (showsPublished || panel === 'publish') && (
              <PublishPopover
                projectName={project.name}
                partId={web.id}
                open={!settingsOpen && panel === 'publish'}
              />
            )}
            {project.externalUrl && (showsPublished || !contentOpen) && (
              <Button variant='ghost' size='icon-sm' asChild>
                <a
                  href={project.externalUrl}
                  target='_blank'
                  rel='noreferrer'
                  aria-label='Open connected site'
                  title='Open connected site'
                  className='cursor-pointer'
                >
                  <ExternalLink className='size-4' />
                </a>
              </Button>
            )}
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    id='project-actions'
                    variant='ghost'
                    size='icon-sm'
                    aria-label='Project actions'
                    className='cursor-pointer'
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align='end'>
                  <DropdownMenuItem asChild className='cursor-pointer'>
                    <SettingsLink path={`applications/${project.id}`}>
                      <Settings2 className='size-4' />
                      Manage project
                    </SettingsLink>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild className='cursor-pointer'>
                    <Link
                      to='.'
                      search={(previous) => ({ ...previous, panel: 'sharing' })}
                    >
                      <Share2 className='size-4' />
                      Share project
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </StudioHeaderSlot>
          {contentOpen ? (
            <SplitView>
              <Outlet />
            </SplitView>
          ) : (
            <div className='flex h-full min-h-0 min-w-0 items-center justify-center overflow-auto p-8'>
              <div className='max-w-lg space-y-3'>
                <Icon className='size-8 text-muted-foreground' />
                <h2 className='text-xl font-semibold'>
                  {projectSummary(project.parts)}
                </h2>
                {project.description && (
                  <p className='text-sm text-muted-foreground'>
                    {project.description}
                  </p>
                )}
                <p className='text-sm text-muted-foreground'>
                  Project setup is ready. The visual builder and project tools
                  are the next implementation phase.
                </p>
                {project.externalUrl && (
                  <Button variant='outline' asChild>
                    <a
                      href={project.externalUrl}
                      target='_blank'
                      rel='noreferrer'
                    >
                      Open connected site
                    </a>
                  </Button>
                )}
              </div>
            </div>
          )}
          {!settingsOpen && <SharingDialog />}
          {canDesign && app && (
            <PageCreation
              app={app}
              open={!settingsOpen && panel === 'new-page'}
            />
          )}
          {canManage && !settingsOpen && (
            <PartDialogs project={project} selectedId={app?.id} />
          )}
          {canManage && (
            <AddPart
              project={project}
              open={!settingsOpen && panel === 'add-part'}
            />
          )}
          {!contentOpen && <Outlet />}
        </section>
      </ProjectCanvasTheme>
    </DndProvider>
  );
}
