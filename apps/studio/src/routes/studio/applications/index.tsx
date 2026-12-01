import { createFileRoute, Link } from '@tanstack/react-router';

import { createCollection, useLiveQuery } from '@tanstack/react-db';

import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useState } from 'react';

import { createResourceLayout } from '../-layout';

import { Button } from '@texivora/ui/components/button';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from '@texivora/ui/components/empty';

import { ApplicationCard } from '../-components/application-card';

import { applicationQueryOptions, workspaceQueryOptions, loadStudioData } from '../-utils/queries';

import { createRouteStates } from '../-utils/route-states';

import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';

const ApplicationsLayout = createResourceLayout({
  resource: 'applications',
  name: 'ApplicationsLayout',
  title: 'Applications',
  description: 'Your managed and shared applications.',
  actions: (
    <Button variant="outline" asChild>
      <Link to="/studio/workspaces">Manage workspaces</Link>
    </Button>
  ),
  menu: (
    <DropdownMenuItem asChild>
      <Link to="/studio/applications" target="_blank" rel="noreferrer">
        Open in new tab
      </Link>
    </DropdownMenuItem>
  ),
});

export const Route = createFileRoute('/studio/applications/')({
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...createRouteStates(ApplicationsLayout),
  component: ApplicationsPage,
});

function ApplicationsPage() {
  const { user } = Route.useRouteContext();
  const { workspaces: initialWorkspaces, applications: initialApplications } = Route.useLoaderData();
  const queryClient = useQueryClient();
  const [collection] = useState(() =>
    createCollection(
      queryCollectionOptions({
        ...applicationQueryOptions(user.id),
        queryClient,
        getKey: (item) => item.id,
        gcTime: 0,
        refetchInterval: 15000,
      }),
    ),
  );
  const live = useLiveQuery((query) => query.from({ application: collection }).orderBy(({ application }) => application.name, 'asc'));
  const workspaces = useQuery({ ...workspaceQueryOptions(user.id), initialData: initialWorkspaces });
  const applications = live.isLoading ? [...initialApplications].sort((a, b) => a.name.localeCompare(b.name)) : live.data;

  return (
    <ApplicationsLayout failed={live.isLoadingError} onRetry={() => void collection.utils.refetch()}>
      {applications.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {applications.map((application) => (
            <ApplicationCard
              key={application.id}
              application={application}
              canManage={Boolean(workspaces.data?.some((workspace) => workspace.id === application.workspaceId))}
            />
          ))}
        </div>
      ) : (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyTitle>
              <h2>Your next project starts here</h2>
            </EmptyTitle>
            <EmptyDescription>
              Create a workspace to register your applications, or accept an invitation to a shared application.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/studio/workspaces" search={{ editor: 'new' }}>
                Create workspace
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </ApplicationsLayout>
  );
}
