import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Outlet } from '@tanstack/react-router';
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
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { ArrowUpRight, Plus, Settings2, Trash2 } from 'lucide-react';
import { createRenderState } from '../../../../../-components/pages/layout';
import { NewProjectLink } from '../../../../../-components/projects/creation/link';
import { ApplicationIcon } from '../../../../../-components/projects/icon';
import { WorkspacesLayout } from '../../../../../-layout';
import { SettingsLink } from '../../../../../-settings/link';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../../../../-utils/queries';
import { projectHref } from '../../../../../projects/-utils/project-href';
import { DeleteWorkspace } from '../../../../-components/delete';
import { WorkspaceEditorDialog } from '../../../../-components/editor-dialog';

const route = getRouteApi('/_studio/workspaces/$workspaceId');
export const detailState = createRenderState({
  state: 'Detail',
  render: function WorkspacePage() {
    const initialData = route.useLoaderData();
    const workspaceId = route.useParams({
      select: ({ workspaceId }) => workspaceId,
    });
    const panel = route.useSearch({
      select: ({ panel }) => panel,
    });
    const workspaces = useQuery({
      ...workspaceQueryOptions(),
      initialData: initialData.workspaces,
    });
    const query = useQuery({
      ...applicationQueryOptions(),
      initialData: initialData.applications,
    });
    const workspace = workspaces.data?.find((item) => item.id === workspaceId);
    const applications =
      query.data?.filter((item) => item.workspaceId === workspaceId) ?? [];

    if (!panel && (workspaces.isPending || (workspace && query.isPending))) {
      return <WorkspacesLayout.DetailLoading />;
    }

    if (!panel && (workspaces.isError || (workspace && query.isError))) {
      return (
        <WorkspacesLayout.DetailError
          onRetry={() =>
            void (workspaces.isError ? workspaces.refetch() : query.refetch())
          }
        />
      );
    }

    if (!workspace) {
      return <WorkspacesLayout.DetailNotFound />;
    }

    return (
      <WorkspacesLayout.Detail
        title={workspace.name}
        description='Projects in this workspace.'
        actions={
          <>
            <Button variant='outline' asChild>
              <SettingsLink
                path={`workspaces/${workspaceId}`}
                aria-label='Edit workspace'
              >
                <Settings2 />
                <span className='hidden sm:inline'>Edit workspace</span>
              </SettingsLink>
            </Button>
            <Button asChild>
              <NewProjectLink aria-label='New project'>
                <Plus />
                <span className='hidden sm:inline'>New project</span>
              </NewProjectLink>
            </Button>
          </>
        }
        menu={
          <DropdownMenuItem asChild variant='destructive'>
            <Link
              to='/workspaces/$workspaceId'
              params={{ workspaceId }}
              search={{ panel: 'delete' }}
            >
              <Trash2 />
              Delete workspace
            </Link>
          </DropdownMenuItem>
        }
      >
        <DeleteWorkspace />
        <WorkspaceEditorDialog />
        {applications.length ? (
          <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
            {applications.map((application) => (
              <Card
                key={application.id}
                role='article'
                className='gap-4 shadow-none'
              >
                <CardHeader>
                  <div className='mb-3 flex items-center justify-between'>
                    <ApplicationIcon
                      name={application.name}
                      url={application.icon.url}
                      monogramColor={application.icon.monogramColor}
                      className='size-10'
                    />
                    <Badge variant='secondary'>Managed</Badge>
                  </div>
                  <CardTitle>
                    <h2>{application.name}</h2>
                  </CardTitle>
                  <CardDescription className='line-clamp-2'>
                    {application.description || 'A project in your workspace.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className='text-xs text-muted-foreground'>
                  {application.externalUrl
                    ? new URL(application.externalUrl).hostname
                    : application.type}
                </CardContent>
                <CardFooter className='mt-auto border-t pt-4'>
                  <Button
                    variant='ghost'
                    className='w-full justify-between'
                    asChild
                  >
                    <Link to={projectHref(application)}>
                      Open project
                      <ArrowUpRight className='size-4' />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <Empty className='border bg-card'>
            <EmptyHeader>
              <EmptyTitle>
                <h2>No projects yet</h2>
              </EmptyTitle>
              <EmptyDescription>
                Create a project to add it to this workspace and your sidebar.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        <Outlet />
      </WorkspacesLayout.Detail>
    );
  },
});
