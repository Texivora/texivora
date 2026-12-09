import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
} from '@tanstack/react-router';
import { projectType, supportsPages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { cn } from '@texivora/ui/lib/utils';
import {
  ExternalLink,
  Globe,
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Share2,
} from 'lucide-react';
import { startTransition, useOptimistic } from 'react';
import { z } from 'zod';
import { StudioHeaderSlot } from '../-components/shell/header';
import { SettingsLink } from '../-settings/link';
import { hasOpenDialog, studioKeys } from '../-utils/keybindings';
import { projectTypes } from '../-utils/project-types';
import { applicationQueryOptions, loadStudioData } from '../-utils/queries';
import { SharingDialog } from '../applications/-components/sharing-dialog';
import { PageCreation } from './-components/editor/page-creation';
import { PublishDialog } from './-components/publish-dialog';
import { ProjectTools } from './-components/tools';
import { ProjectTypeChange } from './-components/type-change';

const searchSchema = z.object({
  projectSidebar: z.boolean().optional().catch(undefined),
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

    if (
      location.pathname.replace(/\/$/, '') ===
        `/projects/${params.projectId}` &&
      project &&
      supportsPages(project.type) &&
      data.workspaces.some((workspace) => workspace.id === project.workspaceId)
    ) {
      throw redirect({
        to: '/projects/$projectId/pages/$pageId',
        params: { projectId: project.id, pageId: project.id },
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
  const { panel, type } = Route.useSearch();
  const navigate = useNavigate();
  const initialData = Route.useLoaderData();
  const settingsOpen = useLocation({
    select: (location) => location.search.settings !== undefined,
  });
  const editorOpen = useLocation({
    select: (location) => location.pathname.includes('/pages/'),
  });
  const locationSearch = useLocation({ select: (location) => location.search });
  const query = useQuery({
    ...applicationQueryOptions(),
    initialData: initialData.applications,
  });
  const project = query.data.find((item) => item.id === projectId);
  const canManage = initialData.workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );

  const canvasOpen = editorOpen && !!project && supportsPages(project.type);
  const urlSidebarVisible =
    searchSchema.parse(locationSearch).projectSidebar ?? !canvasOpen;
  const [sidebarVisible, setSidebarVisible] = useOptimistic(urlSidebarVisible);

  function toggleSidebar() {
    if (!hasOpenDialog()) {
      const next = !sidebarVisible;
      startTransition(async () => {
        setSidebarVisible(next);
        await navigate({
          to: '.',
          search: (previous) => ({
            ...previous,
            projectSidebar: next,
          }),
        });
      });
    }
  }

  useHotkey(studioKeys.sidebar, toggleSidebar, {
    ignoreInputs: false,
    preventDefault: true,
  });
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
      <section
        className={cn(
          'grid h-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] overflow-hidden transition-[grid-template-columns] duration-150 ease-out motion-reduce:transition-none [--project-tools-width:10rem] sm:[--project-tools-width:12rem]',
        )}
        style={{
          gridTemplateColumns: sidebarVisible
            ? 'var(--project-tools-width) minmax(0,1fr)'
            : '0rem minmax(0,1fr)',
        }}
      >
        {!sidebarVisible && <h1 className='sr-only'>{project.name}</h1>}
        <aside
          aria-hidden={!sidebarVisible}
          inert={!sidebarVisible}
          className={cn(
            'min-h-0 overflow-hidden bg-card/70 transition-opacity duration-150 motion-reduce:transition-none',
            !sidebarVisible && 'opacity-0',
          )}
          aria-label='Project tools'
        >
          <div className='h-full w-(--project-tools-width) overflow-y-auto border-r p-4 pt-6'>
            <ProjectTools project={project} canManage={canManage} />
          </div>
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
        <StudioHeaderSlot name='type'>
          {canManage ? (
            <Select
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
              <SelectTrigger
                id='project-type'
                aria-label='Project type'
                className='h-8 w-auto border-0 bg-transparent text-xs shadow-none max-sm:w-9 max-sm:px-1'
              >
                <definition.icon className='size-4 sm:hidden' />
                <SelectValue className='hidden sm:inline' />
              </SelectTrigger>
              <SelectContent>
                {projectType.options.map((value) => {
                  const Icon = projectTypes[value].icon;

                  return (
                    <SelectItem key={value} value={value}>
                      <Icon className='size-4' />
                      {projectTypes[value].label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          ) : (
            <span className='text-xs text-muted-foreground'>
              {definition.label}
            </span>
          )}
        </StudioHeaderSlot>
        <StudioHeaderSlot name='actions'>
          {canManage && supportsPages(project.type) && (
            <Button size='sm' variant='outline' asChild>
              <Link
                to='.'
                search={(previous) => ({ ...previous, panel: 'publish' })}
                aria-label='Publish'
                title='Publish'
                className='cursor-pointer'
              >
                <Globe className='size-4' />
                <span className='hidden sm:inline'>Publish</span>
              </Link>
            </Button>
          )}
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
        {!settingsOpen &&
          panel === 'type' &&
          type &&
          type !== project.type &&
          canManage && (
            <ProjectTypeChange
              key={`${project.id}:${type}`}
              project={project}
              target={type}
            />
          )}
        {editorOpen ? (
          <div
            className={cn(
              'min-h-0 min-w-0 overflow-hidden',
              sidebarVisible && 'sm:col-start-2',
            )}
          >
            <Outlet />
          </div>
        ) : (
          <div
            className={cn(
              'flex min-h-0 min-w-0 items-center justify-center overflow-auto p-8',
              sidebarVisible && 'sm:col-start-2',
            )}
          >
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
        {canManage && supportsPages(project.type) && (
          <PageCreation
            projectId={project.id}
            open={!settingsOpen && panel === 'new-page'}
          />
        )}
        {canManage && supportsPages(project.type) && (
          <PublishDialog
            project={project}
            open={!settingsOpen && panel === 'publish'}
          />
        )}
        {!editorOpen && <Outlet />}
      </section>
    </>
  );
}
