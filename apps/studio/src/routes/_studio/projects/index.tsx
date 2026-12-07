import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ApplicationCard } from '../-components/projects/card';
import { NewProjectLink } from '../-components/projects/creation/link';
import { createResourceLayout } from '../-layout';
import {
  applicationQueryOptions,
  loadStudioData,
  workspaceQueryOptions,
} from '../-utils/queries';

const ProjectsLayout = createResourceLayout({
  resource: 'projects',
  name: 'ProjectsLayout',
  title: 'Projects',
  description: 'Choose a project to open its working environment.',
});

export const Route = createFileRoute('/_studio/projects/')({
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Projects,
});

export function Projects() {
  const workspacesQuery = useQuery(workspaceQueryOptions());
  const workspaces = workspacesQuery.data ?? [];
  const query = useQuery(applicationQueryOptions());

  if (query.isPending || workspacesQuery.isPending) {
    return <ProjectsLayout.Loading />;
  }

  if (query.isError) {
    return <ProjectsLayout.Error onRetry={() => void query.refetch()} />;
  }

  return (
    <ProjectsLayout
      actions={
        <Button asChild>
          {workspaces.length ? (
            <NewProjectLink>New project</NewProjectLink>
          ) : (
            <Link to='/workspaces'>Create workspace</Link>
          )}
        </Button>
      }
    >
      {query.data.length ? (
        <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
          {query.data.map((project) => (
            <ApplicationCard
              key={project.id}
              application={project}
              canManage={workspaces.some(
                (workspace) => workspace.id === project.workspaceId,
              )}
            />
          ))}
        </div>
      ) : (
        <div className='rounded-xl border bg-card p-8'>
          <h2 className='font-medium'>Your next project starts here</h2>
          <p className='mt-2 text-sm text-muted-foreground'>
            Create a workspace, then choose what you want to build.
          </p>
        </div>
      )}
    </ProjectsLayout>
  );
}
