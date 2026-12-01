import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { z } from 'zod';

import { ArrowUpRight, Plus } from 'lucide-react';

import { createResourceLayout } from '../-layout';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@management-platform/ui/components/card';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@management-platform/ui/components/empty';

import { listWorkspaces } from '../../../server/functions';

import { WorkspaceForm } from './-components/form';

import { WorkspaceAvatar } from '../-components/workspace-avatar';

import { DropdownMenuItem } from '@management-platform/ui/components/dropdown-menu';

const WorkspacesLayout = createResourceLayout({ resource: 'workspaces', name: 'WorkspacesLayoutResource' }).makeComposable({
  name: 'WorkspacesLayout',
});
const searchSchema = z.object({ editor: z.literal('new').optional().catch(undefined) });

export const Route = createFileRoute('/studio/workspaces/')({
  validateSearch: searchSchema,
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const { user } = Route.useRouteContext();
  const { editor } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });

  return (
    <WorkspacesLayout>
      <WorkspacesLayout.Header>
        <WorkspacesLayout.Heading>
          <WorkspacesLayout.Title>Workspaces</WorkspacesLayout.Title>
          <WorkspacesLayout.Description>A focused home for each team, client or project.</WorkspacesLayout.Description>
        </WorkspacesLayout.Heading>
        <WorkspacesLayout.Actions>
          <Button asChild>
            <Link to="/studio/workspaces" search={{ editor: 'new' }}>
              <Plus />
              New workspace
            </Link>
          </Button>
          <WorkspacesLayout.Menu>
            <DropdownMenuItem asChild>
              <Link to="/studio/workspaces" target="_blank" rel="noreferrer">
                Open in new tab
              </Link>
            </DropdownMenuItem>
          </WorkspacesLayout.Menu>
        </WorkspacesLayout.Actions>
      </WorkspacesLayout.Header>
      <WorkspacesLayout.Content>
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
                  <WorkspaceAvatar name={workspace.name} imageUrl={workspace.imageUrl} className="mb-4 size-12 rounded-xl" />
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
      </WorkspacesLayout.Content>
    </WorkspacesLayout>
  );
}
