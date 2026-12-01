import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { z } from 'zod';

import { Plus, Settings2, Trash2 } from 'lucide-react';

import { createResourceLayout } from '../-layout';

import { Button } from '@texivora/ui/components/button';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@texivora/ui/components/empty';

import { applicationQueryOptions, workspaceQueryOptions, loadStudioData } from '../-utils/queries';

import { createRouteStates } from '../-utils/route-states';

import { ApplicationCard } from '../-components/application-card';

import { ApplicationForm } from '../-components/application-form';

import { WorkspaceForm } from './-components/form';

import { DeleteWorkspace } from './-components/delete';

import { WorkspaceImageEditor } from './-components/image-editor';

import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';

const WorkspaceLayout = createResourceLayout({
  resource: 'workspaces',
  name: 'WorkspaceLayout',
  title: 'Workspace',
  description: 'Applications in this workspace.',
  notFoundActions: (
    <Button asChild variant="outline">
      <Link to="/studio/workspaces">View workspaces</Link>
    </Button>
  ),
});
const searchSchema = z.object({ panel: z.enum(['edit', 'create-application', 'delete']).optional().catch(undefined) });

export const Route = createFileRoute('/studio/workspaces/$workspaceId')({
  validateSearch: searchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...createRouteStates(WorkspaceLayout),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { user } = Route.useRouteContext();
  const initialData = Route.useLoaderData();
  const { workspaceId } = Route.useParams();
  const { panel } = Route.useSearch();
  const navigate = Route.useNavigate();
  const workspaces = useQuery({ ...workspaceQueryOptions(user.id), initialData: initialData.workspaces });
  const query = useQuery({ ...applicationQueryOptions(user.id), initialData: initialData.applications });
  const workspace = workspaces.data?.find((item) => item.id === workspaceId);
  const applications = query.data?.filter((item) => item.workspaceId === workspaceId) ?? [];

  return (
    <WorkspaceLayout
      title={workspaces.isPending ? 'Workspace' : (workspace?.name ?? 'Workspace unavailable')}
      pending={workspaces.isPending || (!!workspace && !panel && query.isPending)}
      failed={workspaces.isError || (!!workspace && !panel && query.isError)}
      notFound={!workspace}
      onRetry={() => void (workspaces.isError ? workspaces.refetch() : query.refetch())}
      actions={
        workspace ? (
          <>
            <Button variant="outline" asChild>
              <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'edit' }} aria-label="Edit workspace">
                <Settings2 />
                <span className="hidden sm:inline">Edit workspace</span>
              </Link>
            </Button>
            <Button asChild>
              <Link
                to="/studio/workspaces/$workspaceId"
                params={{ workspaceId }}
                search={{ panel: 'create-application' }}
                aria-label="Register application"
              >
                <Plus />
                <span className="hidden sm:inline">Register application</span>
              </Link>
            </Button>
          </>
        ) : null
      }
      menu={
        workspace ? (
          <>
            <DropdownMenuItem asChild variant="destructive">
              <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'delete' }}>
                <Trash2 />
                Delete workspace
              </Link>
            </DropdownMenuItem>
          </>
        ) : null
      }
    >
      {workspace && panel === 'delete' ? (
        <DeleteWorkspace
          workspace={workspace}
          actorId={user.id}
          onCancel={() => void navigate({ search: {} })}
          onDeleted={async () => {
            await navigate({ to: '/studio/workspaces' });
          }}
        />
      ) : null}
      {workspace ? (
        panel === 'edit' ? (
          <div className="max-w-xl space-y-6">
            <WorkspaceImageEditor workspace={workspace} actorId={user.id} />
            <WorkspaceForm
              key={workspace?.id}
              actorId={user.id}
              workspace={workspace}
              onSaved={async () => {
                await navigate({ search: {} });
              }}
              onCancel={() => void navigate({ search: {} })}
            />
            <div className="rounded-xl border border-destructive/20 bg-card p-5">
              <p className="mb-3 text-sm font-medium">Workspace access</p>
              <Button variant="destructive" asChild>
                <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'delete' }}>
                  <Trash2 />
                  Delete workspace
                </Link>
              </Button>
            </div>
          </div>
        ) : panel === 'create-application' ? (
          <ApplicationForm
            key={workspaceId}
            actorId={user.id}
            workspaceId={workspaceId}
            onSaved={async (applicationId) => {
              await navigate({ to: '/studio/applications/$applicationId', params: { applicationId } });
            }}
            onCancel={() => void navigate({ search: {} })}
          />
        ) : applications.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {applications.map((application) => (
              <ApplicationCard key={application.id} application={application} canManage />
            ))}
          </div>
        ) : (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyTitle>
                <h2>No applications yet</h2>
              </EmptyTitle>
              <EmptyDescription>Register an application to add it to this workspace and your sidebar.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      ) : null}
    </WorkspaceLayout>
  );
}
