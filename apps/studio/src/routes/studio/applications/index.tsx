import { createFileRoute, Link } from '@tanstack/react-router';

import { createCollection, useLiveQuery } from '@tanstack/react-db';

import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useState } from 'react';

import { createResourceLayout } from '../-layout';

import { Button } from '@texivora/ui/components/button';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from '@texivora/ui/components/empty';

import { ApplicationCard } from '../-components/application-card';

import { listApplications, listWorkspaces } from '../../../server/functions';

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

export const Route = createFileRoute('/studio/applications/')({ component: ApplicationsPage });

function ApplicationsPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [collection] = useState(() =>
    createCollection(
      queryCollectionOptions({
        queryKey: ['applications', user.id],
        queryFn: () => listApplications(),
        queryClient,
        getKey: (item) => item.id,
        gcTime: 0,
        refetchInterval: 15000,
      }),
    ),
  );
  const live = useLiveQuery((query) => query.from({ application: collection }).orderBy(({ application }) => application.name, 'asc'));
  const workspaces = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });

  return (
    <ApplicationsLayout pending={live.isLoading} failed={live.isLoadingError} onRetry={() => void collection.utils.refetch()}>
      {live.data.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {live.data.map((application) => (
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
