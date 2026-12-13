import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowUpRight } from 'lucide-react';
import { NewProjectLink } from '../-components/projects/creation/link';
import { ApplicationIcon } from '../-components/projects/icon';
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
          <NewProjectLink>New project</NewProjectLink>
        </Button>
      }
    >
      {query.data.length ? (
        <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
          {query.data.map((project) => (
            <Card key={project.id} role='article' className='gap-4 shadow-none'>
              <CardHeader>
                <div className='mb-3 flex items-center justify-between'>
                  <ApplicationIcon
                    name={project.name}
                    url={project.icon.url}
                    monogramColor={project.icon.monogramColor}
                    className='size-10'
                  />
                  <Badge variant='secondary'>
                    {workspaces.some(
                      (workspace) => workspace.id === project.workspaceId,
                    )
                      ? 'Managed'
                      : 'Shared with you'}
                  </Badge>
                </div>
                <CardTitle>
                  <h2>{project.name}</h2>
                </CardTitle>
                <CardDescription className='line-clamp-2'>
                  {project.description || 'A project in your workspace.'}
                </CardDescription>
              </CardHeader>
              <CardContent className='text-xs text-muted-foreground'>
                {project.externalUrl
                  ? new URL(project.externalUrl).hostname
                  : project.type}
              </CardContent>
              <CardFooter className='mt-auto border-t pt-4'>
                <Button
                  variant='ghost'
                  className='w-full justify-between'
                  asChild
                >
                  <Link
                    to='/projects/$projectId'
                    params={{ projectId: project.id }}
                  >
                    Open project
                    <ArrowUpRight className='size-4' />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className='rounded-xl border bg-card p-8'>
          <h2 className='font-medium'>Your next project starts here</h2>
          <p className='mt-2 text-sm text-muted-foreground'>
            Choose what you want to build, then select or create its workspace.
          </p>
        </div>
      )}
    </ProjectsLayout>
  );
}
