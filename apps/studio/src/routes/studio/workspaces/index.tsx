import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { z } from 'zod';

import { ArrowUpRight, Plus } from 'lucide-react';

import { createResourceLayout } from '../-layout';

import { Button } from '@texivora/ui/components/button';

import { Card, CardHeader, CardTitle, CardDescription, CardFooter } from '@texivora/ui/components/card';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription } from '@texivora/ui/components/empty';

import { workspaceQueryOptions, loadStudioData } from '../-utils/queries';

import { createRouteStates } from '../-utils/route-states';

import { WorkspaceForm } from './-components/form';

import { WorkspaceAvatar } from '../-components/workspace-avatar';

import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';

const WorkspacesLayout = createResourceLayout({
  resource: 'workspaces',
  name: 'WorkspacesLayout',
  title: 'Workspaces',
  description: 'A focused home for each team, client or project.',
  actions: (
    <Button asChild>
      <Link to="/studio/workspaces" search={{ editor: 'new' }}>
        <Plus />
        New workspace
      </Link>
    </Button>
  ),
  menu: (
    <DropdownMenuItem asChild>
      <Link to="/studio/workspaces" target="_blank" rel="noreferrer">
        Open in new tab
      </Link>
    </DropdownMenuItem>
  ),
});
const searchSchema = z.object({ editor: z.literal('new').optional().catch(undefined) });

export const Route = createFileRoute('/studio/workspaces/')({
  validateSearch: searchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...createRouteStates(WorkspacesLayout),
  component: WorkspacesPage,
});

function WorkspacesPage() {
  const { user } = Route.useRouteContext();
  const { workspaces: initialWorkspaces } = Route.useLoaderData();
  const { editor } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery({ ...workspaceQueryOptions(user.id), initialData: initialWorkspaces });

  return (
    <WorkspacesLayout
      pending={editor !== 'new' && query.isPending}
      failed={editor !== 'new' && query.isError}
      onRetry={() => void query.refetch()}
    >
      {editor === 'new' ? (
        <WorkspaceForm
          actorId={user.id}
          onSaved={async (workspaceId) => {
            await navigate({ to: '/studio/workspaces/$workspaceId', params: { workspaceId } });
          }}
          onCancel={() => void navigate({ search: {} })}
        />
      ) : query.data?.length ? (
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
    </WorkspacesLayout>
  );
}
