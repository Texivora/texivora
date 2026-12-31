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
  allowsActions,
  type BaseSizeClass,
  colorScheme,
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
import { ProjectPlugins } from '../../-components/plugins/studio-plugins';
import {
  StudioHeaderSlot,
  useFillsHeader,
} from '../../-components/shell/header-slot';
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
import { ProjectFonts } from '../-components/fonts';
import { AddPart } from '../-components/parts/add-part';
import { PartDialogs } from '../-components/parts/part-dialogs';
import { PublishPopover } from '../-components/publish/publish-popover';
import { SplitView } from '../-components/split/view';
import { ProjectTools } from '../-components/tools';
import { useProjectBar } from '../-hooks/project-bar';
import {
  projectIcon,
  projectSummary,
  selectedApp,
  selectedWebApp,
} from '../-utils/parts';
import { onlyEditsContent } from '../-utils/project-href';
import { sizeClassLabels } from '../-utils/size-preview';
import { decodePane, noSplit, splitKeys, splitSearch } from '../-utils/split';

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
  // What is open inside Publish, such as `domains`.
  detail: z.string().optional().catch(undefined),
  // The part a rename or archive dialog acts on.
  part: z.string().optional().catch(undefined),
  // The color scheme canvases show; the site's own when unset.
  scheme: colorScheme.optional().catch(undefined),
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

    const isOverview =
      location.pathname.replace(/\/$/, '') === `/projects/${params.projectId}`;

    if (isOverview && project && onlyEditsContent(project)) {
      throw redirect({
        to: '/projects/$projectId/$screen',
        params: { projectId: project.id, screen: 'content' },
        search: true,
        replace: true,
      });
    }

    if (
      isOverview &&
      project &&
      app &&
      allowsActions(project.actions, 'editor.editPages')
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
  const { contentOpen } = useProjectBar();
  const query = useQuery({
    ...applicationQueryOptions(),
    initialData: initialData.applications,
  });
  const project = query.data.find((item) => item.id === projectId);
  // Designers edit pages and publish; only owners share and change the
  // project's parts and settings.
  const canPublish = project
    ? allowsActions(project.actions, 'workspace.publishSite')
    : false;
  const canEditPages = project
    ? allowsActions(project.actions, 'editor.editPages')
    : false;
  const canManage = project
    ? allowsActions(project.actions, 'workspace.manageProject')
    : false;
  const canShare = project
    ? allowsActions(project.actions, 'workspace.shareProject')
    : false;
  const app = project && selectedApp(project.parts, partId);
  const web = project && selectedWebApp(project.parts, partId);

  // Only the overview is not a screen that says so itself.
  useFillsHeader(!contentOpen);

  const sidebarVisible = useProjectSidebar();
  const sidebarMotion = useProjectSidebarMotion();

  useHotkey(
    studioKeys.publish,
    () => {
      if (canPublish && web && !hasOpenDialog()) {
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
        <ProjectPlugins projectId={projectId}>
          <ProjectFonts />
          <section className='h-full min-h-0 min-w-0 overflow-hidden'>
            {!sidebarVisible && <h1 className='sr-only'>{project.name}</h1>}
            <aside
              aria-hidden={!sidebarVisible}
              inert={!sidebarVisible}
              className={cn(
                'fixed inset-y-0 left-(--studio-rail-width) z-10 w-(--project-sidebar-width) overflow-y-auto border-r bg-card p-4 pt-6',
                sidebarMotion &&
                  'transition-[translate,opacity] duration-150 ease-out motion-reduce:transition-none',
                !sidebarVisible &&
                  'pointer-events-none -translate-x-full opacity-0',
              )}
              aria-label='Project tools'
            >
              <ProjectTools project={project} />
            </aside>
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
            {canEditPages && app && (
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
        </ProjectPlugins>
      </ProjectCanvasTheme>
    </DndProvider>
  );
}
