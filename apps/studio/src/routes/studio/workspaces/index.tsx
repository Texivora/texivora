import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { Building2, ArrowUpRight, Plus } from 'lucide-react';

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

import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@management-platform/ui/components/card';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@management-platform/ui/components/empty';

import { listWorkspaces } from '../../../server/functions';

import { WorkspaceForm } from './-components/form';

export const Route = createFileRoute('/studio/workspaces/')({
  validateSearch: (search: Record<string, unknown>): { editor?: 'new' | undefined } => ({
    editor: search.editor === 'new' ? 'new' : undefined,
  }),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const { user } = Route.useRouteContext();
  const { editor } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });

  return (
    <Page>
      <PageHeader>
        <PageHeading>
          <PageTitle>Workspaces</PageTitle>
          <PageDescription>A focused home for each team, client or project.</PageDescription>
        </PageHeading>
        <PageActions>
          <Button asChild>
            <Link to="/studio/workspaces" search={{ editor: 'new' }}>
              <Plus />
              New workspace
            </Link>
          </Button>
        </PageActions>
      </PageHeader>
      <PageContent>
        {editor === 'new' ? (
          <WorkspaceForm
            actorId={user.id}
            onSaved={async (workspaceId) => {
              await navigate({ to: '/studio/workspaces/$workspaceId', params: { workspaceId } });
            }}
            onCancel={() => void navigate({ search: {} })}
          />
        ) : query.isPending ? (
          <p role="status">Loading workspaces…</p>
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertDescription>
              Unable to load workspaces.{' '}
              <Button variant="link" onClick={() => void query.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : query.data.length ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.map((workspace) => (
              <Card role="article" key={workspace.id} className="shadow-none">
                <CardHeader>
                  <Building2 className="mb-4 size-6 text-primary" />
                  <CardTitle>
                    <h2>{workspace.name}</h2>
                  </CardTitle>
                  <CardDescription>Applications and client collaboration.</CardDescription>
                </CardHeader>
                <CardFooter>
                  <Button variant="ghost" className="w-full justify-between" asChild>
                    <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId: workspace.id }}>
                      Open workspace
                      <ArrowUpRight className="size-4" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <Empty className="border bg-card">
            <EmptyHeader>
              <EmptyTitle>
                <h2>Start with a workspace</h2>
              </EmptyTitle>
              <EmptyDescription>Create a home for your applications and client projects.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </PageContent>
    </Page>
  );
}
