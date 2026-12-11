import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
  useParams,
} from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { cn } from '@texivora/ui/lib/utils';
import {
  ExternalLink,
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Share2,
} from 'lucide-react';
import { z } from 'zod';
import { StudioHeaderSlot } from '../-components/shell/header';
import {
  setProjectSidebar,
  useProjectSidebar,
  useProjectSidebarMotion,
} from '../-hooks/project-sidebar';
import { SettingsLink } from '../-settings/link';
import { hasOpenDialog, studioKeys } from '../-utils/keybindings';
import { projectTypes } from '../-utils/project-types';
import { applicationQueryOptions, loadStudioData } from '../-utils/queries';
import { SharingDialog } from '../applications/-components/sharing-dialog';
import { PageCreation } from './-components/editor/page-creation';
import { PublishButton, PublishDialog } from './-components/publish-dialog';
import { ProjectTools } from './-components/tools';
import { ProjectTypeChange } from './-components/type-change';
import { webApp } from './-utils/parts';

const searchSchema = z.object({
  panel: z
    .enum(['sharing', 'type', 'new-page', 'publish'])
    .optional()
    .catch(undefined),
  type: projectType.optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/projects/$projectId')({
  validateSearch: searchSchema,
  loader: async ({ context, params, location }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );
    const web = project && webApp(project.parts);

    if (
      location.pathname.replace(/\/$/, '') ===
        `/projects/${params.projectId}` &&
      project &&
      web &&
      data.workspaces.some((workspace) => workspace.id === project.workspaceId)
    ) {
      // A default Web app and its Home page share their project's ID.
      throw redirect({
        to: '/projects/$projectId/apps/$partId/pages/$pageId',
        params: { projectId: project.id, partId: web.id, pageId: web.id },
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
  // Pages are added to the open app, or the Web app from the project page.
  const { partId } = useParams({ strict: false });
  const { panel, type } = Route.useSearch();
  const navigate = useNavigate();
  const initialData = Route.useLoaderData();
  const settingsOpen = useLocation({
    select: (location) => location.search.settings !== undefined,
  });
  // Pages and releases fill the project's content area themselves.
  const contentOpen = useLocation({
    select: (location) =>
      location.pathname.includes('/pages/') ||
      /\/releases\/?$/.test(location.pathname),
  });
  const query = useQuery({
    ...applicationQueryOptions(),
    initialData: initialData.applications,
  });
  const project = query.data.find((item) => item.id === projectId);
  const canManage = initialData.workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const web = project && webApp(project.parts);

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
      if (canManage && web && !hasOpenDialog()) {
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
      if (canManage && !hasOpenDialog()) {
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

  const definition = projectTypes[project.type];

  return (
    <>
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
          <ProjectTools project={project} canManage={canManage} />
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
          {canManage && web && <PublishButton projectId={project.id} />}
          {project.externalUrl && (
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
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className='cursor-pointer'>
                    <definition.icon className='size-4' />
                    Project type
                    <span className='ml-auto pl-4 text-xs text-muted-foreground'>
                      {definition.label}
                    </span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={project.type}
                      onValueChange={(value) => {
                        const next = projectType.parse(value);

                        if (next !== project.type) {
                          void navigate({
                            to: '.',
                            search: (previous) => ({
                              ...previous,
                              panel: 'type',
                              type: next,
                            }),
                          });
                        }
                      }}
                    >
                      {projectType.options.map((value) => {
                        const Icon = projectTypes[value].icon;

                        return (
                          <DropdownMenuRadioItem
                            key={value}
                            value={value}
                            className='cursor-pointer'
                          >
                            <Icon className='size-4' />
                            {projectTypes[value].label}
                          </DropdownMenuRadioItem>
                        );
                      })}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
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
        {!settingsOpen &&
          panel === 'type' &&
          type &&
          type !== project.type &&
          canManage && (
            <ProjectTypeChange
              key={`${project.id}:${type}`}
              project={project}
              target={type}
              focusTarget='project-actions'
            />
          )}
        {contentOpen ? (
          <div className='h-full min-h-0 min-w-0 overflow-hidden'>
            <Outlet />
          </div>
        ) : (
          <div className='flex h-full min-h-0 min-w-0 items-center justify-center overflow-auto p-8'>
            <div className='max-w-lg space-y-3'>
              <definition.icon className='size-8 text-muted-foreground' />
              <h2 className='text-xl font-semibold'>
                Your {definition.label.toLowerCase()} workspace
              </h2>
              <p className='text-sm text-muted-foreground'>
                {project.description || definition.description}
              </p>
              <p className='text-sm text-muted-foreground'>
                Project setup is ready. The visual builder and project tools are
                the next implementation phase.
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
        {canManage && web && (
          <PageCreation
            projectId={project.id}
            partId={partId ?? web.id}
            open={!settingsOpen && panel === 'new-page'}
          />
        )}
        {canManage && web && (
          <PublishDialog
            project={project}
            partId={web.id}
            open={!settingsOpen && panel === 'publish'}
          />
        )}
        {!contentOpen && <Outlet />}
      </section>
    </>
  );
}
