import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { projectType } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { SidebarTrigger } from '@texivora/ui/components/sidebar';
import { z } from 'zod';
import { changeProjectType } from '../../../server/functions';
import { ApplicationIcon } from '../-components/application-icon';
import { projectTypes } from '../-utils/project-types';
import { applicationQueryOptions, loadStudioData } from '../-utils/queries';
import { SharingDialog } from '../applications/-components/sharing-dialog';

const searchSchema = z.object({
  panel: z.enum(['sharing', 'type']).optional().catch(undefined),
  type: projectType.optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/projects/$projectId')({
  validateSearch: searchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Project,
});

function Project() {
  const { projectId } = Route.useParams();
  const { panel, type } = Route.useSearch();
  const navigate = Route.useNavigate();
  const initialData = Route.useLoaderData();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...applicationQueryOptions(),
    initialData: initialData.applications,
  });
  const project = query.data.find((item) => item.id === projectId);
  const canManage = initialData.workspaces.some(
    (workspace) => workspace.id === project?.workspaceId,
  );
  const mutation = useMutation({
    mutationFn: changeProjectType,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      await navigate({ search: {} });
    },
  });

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
    <section className='flex min-h-svh flex-col'>
      <header
        data-slot='page-header'
        className='flex flex-wrap items-center gap-3 border-b bg-card px-5 py-3'
      >
        <SidebarTrigger />
        {canManage && (
          <Button variant='ghost' size='sm' asChild>
            <Link
              to='/workspaces/$workspaceId'
              params={{ workspaceId: project.workspaceId }}
              aria-label={`Back to ${initialData.workspaces.find((workspace) => workspace.id === project.workspaceId)?.name ?? 'workspace'}`}
            >
              Workspace
            </Link>
          </Button>
        )}
        <ApplicationIcon
          name={project.name}
          url={project.icon.url}
          monogramColor={project.icon.monogramColor}
          className='size-7'
        />
        <h1 className='min-w-0 flex-1 truncate text-sm font-semibold'>
          {project.name}
        </h1>
        <span className='text-xs text-muted-foreground'>
          {definition.label}
        </span>
        {canManage && (
          <>
            <Button variant='ghost' size='sm' asChild>
              <Link to='.' search={{ panel: 'type' }}>
                Project type
              </Link>
            </Button>
            <Button variant='ghost' size='sm' asChild>
              <Link
                to='/settings/applications/$applicationId'
                params={{ applicationId: project.id }}
              >
                Manage project
              </Link>
            </Button>
            <Button variant='outline' size='sm' asChild>
              <Link to='.' search={{ panel: 'sharing' }}>
                Share project
              </Link>
            </Button>
          </>
        )}
      </header>
      {panel === 'type' && canManage && (
        <div className='space-y-4 border-b bg-card p-5'>
          <h2 className='font-medium'>Change project type</h2>
          <p className='max-w-2xl text-sm text-muted-foreground'>
            Your project keeps its identity, content, installations and sharing.
            Features unavailable in the selected type are disabled. Switching
            back restores access to compatible features.
          </p>
          <Select
            value={type ?? project.type}
            disabled={mutation.isPending}
            onValueChange={(value) => {
              void navigate({
                search: { panel: 'type', type: projectType.parse(value) },
              });
            }}
          >
            <SelectTrigger aria-label='Project type' className='w-64'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projectType.options.map((value) => (
                <SelectItem key={value} value={value}>
                  {projectTypes[value].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {type && type !== project.type && (
            <p role='status' className='text-sm'>
              Available areas: {projectTypes[type].tools.join(', ')}.{' '}
              {type === 'static-site' || type === 'cms'
                ? 'Notes execution will be disabled; stored notes are retained.'
                : 'Compatible Notes installations can execute again.'}
            </p>
          )}
          <div className='flex gap-2'>
            <Button
              disabled={!type || type === project.type || mutation.isPending}
              onClick={() => {
                if (type) {
                  mutation.mutate({
                    data: {
                      id: project.id,
                      expectedRevision: project.configurationRevision,
                      type,
                    },
                  });
                }
              }}
            >
              Apply type
            </Button>
            <Button
              variant='ghost'
              disabled={mutation.isPending}
              onClick={() => void navigate({ search: {} })}
            >
              Cancel
            </Button>
          </div>
          {mutation.isError && (
            <p role='alert'>
              Could not change the type. Refresh the project and try again;
              another change may have been saved.
            </p>
          )}
        </div>
      )}
      <div className='flex flex-1'>
        <aside
          className='hidden sm:block w-48 shrink-0 border-r bg-card/70 p-4'
          aria-label='Project tools'
        >
          <p className='mb-4 text-xs font-medium text-muted-foreground'>
            {definition.label}
          </p>
          {definition.tools.map((tool) => (
            <div
              key={tool}
              className='mb-3 flex items-center justify-between text-sm text-muted-foreground'
            >
              <span>{tool}</span>
              <span className='text-[10px]'>Planned</span>
            </div>
          ))}
        </aside>
        <div className='flex flex-1 items-center justify-center p-8'>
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
                <a href={project.externalUrl} target='_blank' rel='noreferrer'>
                  Open connected site
                </a>
              </Button>
            )}
          </div>
        </div>
      </div>
      <SharingDialog />
    </section>
  );
}
