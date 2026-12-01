import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { Plus, Settings2 } from 'lucide-react';

import {
  Page,
  PageHeader,
  PageHeading,
  PageTitle,
  PageDescription,
  PageActions,
  PageContent,
} from '@management-platform/ui/components/page';

import { Button } from '@management-platform/ui/components/button';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@management-platform/ui/components/empty';

import { listApplications, listWorkspaces } from '../../../server/functions';

import { ApplicationCard } from '../-components/application-card';

import { ApplicationForm } from '../-components/application-form';

import { WorkspaceForm } from './-components/form';

export const Route = createFileRoute('/studio/workspaces/$workspaceId')({
  validateSearch: (search: Record<string, unknown>): { panel?: 'edit' | 'create-application' | undefined } => ({
    panel: search.panel === 'edit' || search.panel === 'create-application' ? search.panel : undefined,
  }),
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

  if (workspaces.isPending) {
    return (
      <Page>
        <PageHeader>
          <PageHeading>
            <PageTitle>Workspace</PageTitle>
            <PageDescription>Loading workspace…</PageDescription>
          </PageHeading>
        </PageHeader>
        <PageContent>
          <p role="status">Loading workspace…</p>
        </PageContent>
      </Page>
    );
  }

  if (!workspace) {
    return (
      <Page>
        <PageHeader>
          <PageHeading>
            <PageTitle>Workspace unavailable</PageTitle>
            <PageDescription>This workspace is unavailable or you do not have access.</PageDescription>
          </PageHeading>
        </PageHeader>
        <PageContent>
          <Button asChild variant="outline">
            <Link to="/studio/workspaces">View workspaces</Link>
          </Button>
        </PageContent>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>{workspace.name}</PageTitle>
          <PageDescription>Applications in this workspace.</PageDescription>
        </PageHeading>
        <PageActions>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'edit' }}>
                <Settings2 />
                Edit workspace
              </Link>
            </Button>
            <Button asChild>
              <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId }} search={{ panel: 'create-application' }}>
                <Plus />
                Register application
              </Link>
            </Button>
          </div>
        </PageActions>
      </PageHeader>
      <PageContent>
        {panel === 'edit' ? (
          <WorkspaceForm
            key={workspace.id}
            actorId={user.id}
            workspace={workspace}
            onSaved={async () => {
              await navigate({ search: {} });
            }}
            onCancel={() => void navigate({ search: {} })}
          />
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
      </PageContent>
    </Page>
  );
}
