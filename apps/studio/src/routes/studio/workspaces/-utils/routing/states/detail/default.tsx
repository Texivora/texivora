import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import { ApplicationCard } from '../../../../../-components/application-card';
import { ApplicationDialog } from '../../../../../-components/application-dialog';
import { createRenderState, WorkspacesLayout } from '../../../../../-layout';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../../../../-utils/queries';
import { DeleteWorkspace } from '../../../../-components/delete';
import { WorkspaceEditorDialog } from '../../../../-components/editor-dialog';

const route = getRouteApi('/studio/workspaces/$workspaceId');
export const detailState = createRenderState({
  state: 'Detail',
  render: function WorkspacePage() {
    const user = route.useRouteContext({
      select: ({ user }) => user,
    });
    const initialData = route.useLoaderData();
    const workspaceId = route.useParams({
      select: ({ workspaceId }) => workspaceId,
    });
    const panel = route.useSearch({
      select: ({ panel }) => panel,
    });
    const workspaces = useQuery({
      ...workspaceQueryOptions(user.id),
      initialData: initialData.workspaces,
    });
    const query = useQuery({
      ...applicationQueryOptions(user.id),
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
        description='Applications in this workspace.'
        actions={
          <>
            <Button variant='outline' asChild>
              <Link
                to='/studio/settings/workspaces/$workspaceId'
                params={{ workspaceId }}
                aria-label='Edit workspace'
              >
                <Settings2 />
                <span className='hidden sm:inline'>Edit workspace</span>
              </Link>
            </Button>
            <Button asChild>
              <Link
                to='/studio/workspaces/$workspaceId'
                params={{ workspaceId }}
                search={{ panel: 'create-application' }}
                aria-label='Register application'
              >
                <Plus />
                <span className='hidden sm:inline'>Register application</span>
              </Link>
            </Button>
          </>
        }
        menu={
          <DropdownMenuItem asChild variant='destructive'>
            <Link
              to='/studio/workspaces/$workspaceId'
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
        <ApplicationDialog />
        {applications.length ? (
          <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
            {applications.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                canManage
              />
            ))}
          </div>
        ) : (
          <Empty className='border bg-card'>
            <EmptyHeader>
              <EmptyTitle>
                <h2>No applications yet</h2>
              </EmptyTitle>
              <EmptyDescription>
                Register an application to add it to this workspace and your
                sidebar.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </WorkspacesLayout.Detail>
    );
  },
});
