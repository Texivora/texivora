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
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Share2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { SettingsLink } from '../-settings/link';
import { projectTypes } from '../-utils/project-types';
import { applicationQueryOptions, loadStudioData } from '../-utils/queries';
import { SharingDialog } from '../applications/-components/sharing-dialog';
import { EditorHeaderContext } from './-components/editor/header';
import { ProjectTools } from './-components/tools';
import { ProjectTypeChange } from './-components/type-change';

const searchSchema = z.object({
  projectSidebar: z.boolean().optional().catch(undefined),
  panel: z.enum(['sharing', 'type', 'new-page']).optional().catch(undefined),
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
  const [leading, setLeading] = useState<HTMLElement | null>(null);
  const [trailing, setTrailing] = useState<HTMLElement | null>(null);
  const headerSlots = useMemo(
    () => ({ leading, trailing }),
    [leading, trailing],
  );
  const settingsOpen = useLocation({
    select: (location) => location.pathname.includes('/settings'),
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
  const canvasOpen = editorOpen && supportsPages(project.type);
  const sidebarVisible =
    !canvasOpen || searchSchema.parse(locationSearch).projectSidebar === true;

  return (
    <EditorHeaderContext value={headerSlots}>
      <section
        className={cn(
          'grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden',
          sidebarVisible &&
            'grid-rows-[auto_auto_minmax(0,1fr)] sm:grid-cols-[12rem_minmax(0,1fr)] sm:grid-rows-[auto_minmax(0,1fr)]',
        )}
      >
        {!sidebarVisible && <h1 className='sr-only'>{project.name}</h1>}
        {sidebarVisible && (
          <aside
            className='min-h-0 overflow-y-auto border-r bg-card/70 p-4 pt-6 sm:row-span-2'
            aria-label='Project tools'
          >
            <ProjectTools project={project} canManage={canManage} />
          </aside>
        )}
        <header
          data-slot='page-header'
          className={cn(
            'flex h-14 shrink-0 items-center gap-2 border-b bg-card px-3',
            sidebarVisible && 'sm:col-start-2',
          )}
        >
          {canvasOpen && (
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              aria-label='Toggle project sidebar'
              aria-pressed={sidebarVisible}
              className='cursor-pointer'
              onClick={() =>
                void navigate({
                  to: '.',
                  search: (previous) => ({
                    ...previous,
                    projectSidebar: !sidebarVisible,
                  }),
                })
              }
            >
              <PanelLeft />
            </Button>
          )}
          <div
            ref={setLeading}
            className='flex min-w-0 flex-1 items-center gap-2'
          />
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
                className='h-8 w-auto border-0 bg-transparent text-xs shadow-none'
              >
                <SelectValue />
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
          <div ref={setTrailing} className='flex shrink-0 items-center gap-2' />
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
        </header>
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
        {!editorOpen && <Outlet />}
      </section>
    </EditorHeaderContext>
  );
}
