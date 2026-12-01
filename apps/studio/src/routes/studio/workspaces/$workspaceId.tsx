import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { z } from 'zod';

import { Plus, Settings2, Trash2 } from 'lucide-react';

import { createResourceLayout } from '../-layout';

import { Button } from '@management-platform/ui/components/button';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@management-platform/ui/components/empty';

import { listApplications, listWorkspaces } from '../../../server/functions';

import { ApplicationCard } from '../-components/application-card';

import { ApplicationForm } from '../-components/application-form';

import { WorkspaceForm } from './-components/form';

import { DeleteWorkspace } from './-components/delete';

import { WorkspaceImageEditor } from './-components/image-editor';

import { DropdownMenuItem } from '@management-platform/ui/components/dropdown-menu';

const WorkspaceLayoutResource = createResourceLayout({ resource: 'workspaces', name: 'WorkspaceLayoutResource' });
const WorkspaceLayout = WorkspaceLayoutResource.makeComposable({ name: 'WorkspaceLayout' });
const searchSchema = z.object({ panel: z.enum(['edit', 'create-application', 'delete']).optional().catch(undefined) });

export const Route = createFileRoute('/studio/workspaces/$workspaceId')({
  validateSearch: searchSchema,
  component: WorkspacePage,
});

function WorkspacePage() {
  const { user } = Route.useRouteContext();
  const { workspaceId } = Route.useParams();
  const { panel } = Route.useSearch();
  const navigate = Route.useNavigate();
  const workspaces = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });
  const query = useQuery({ queryKey: ['applications', user.id], queryFn: () => listApplications() });
  const workspace = workspaces.data?.find((item) => item.id === workspaceId);
  const applications = query.data?.filter((item) => item.workspaceId === workspaceId) ?? [];

  return (
    <WorkspaceLayout>
      <WorkspaceLayout.Header>
        <WorkspaceLayout.Heading>
          <WorkspaceLayout.Title>{workspaces.isPending ? 'Workspace' : (workspace?.name ?? 'Workspace unavailable')}</WorkspaceLayout.Title>
          <WorkspaceLayout.Description>Applications in this workspace.</WorkspaceLayout.Description>
        </WorkspaceLayout.Heading>
        {workspace ? (
          <WorkspaceLayout.Actions>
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
            <WorkspaceLayout.Menu>
              <DropdownMenuItem asChild variant="destructive">
                <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'delete' }}>
                  <Trash2 />
                  Delete workspace
                </Link>
              </DropdownMenuItem>
            </WorkspaceLayout.Menu>
          </WorkspaceLayout.Actions>
        ) : null}
      </WorkspaceLayout.Header>
      <WorkspaceLayout.Content>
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
        {workspaces.isPending ? (
          <WorkspaceLayoutResource.Loading />
        ) : workspaces.isError ? (
          <WorkspaceLayoutResource.Error>
            <Button variant="link" onClick={() => void workspaces.refetch()}>
              Try again
            </Button>
          </WorkspaceLayoutResource.Error>
        ) : !workspace ? (
          <WorkspaceLayoutResource.NotFound>
            <Button asChild variant="outline">
              <Link to="/studio/workspaces">View workspaces</Link>
            </Button>
          </WorkspaceLayoutResource.NotFound>
        ) : panel === 'edit' ? (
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
        ) : query.isPending ? (
          <p role="status">Loading applications…</p>
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              Unable to load applications.{' '}
              <Button variant="link" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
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
        )}
      </WorkspaceLayout.Content>
    </WorkspaceLayout>
  );
}
