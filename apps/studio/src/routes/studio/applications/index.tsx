import { createFileRoute, Link } from '@tanstack/react-router';

import { createCollection, useLiveQuery } from '@tanstack/react-db';

import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useState } from 'react';

import { createResourceLayout } from '../-layout';

import { Button } from '@management-platform/ui/components/button';

import { Alert, AlertDescription } from '@management-platform/ui/components/alert';

import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from '@management-platform/ui/components/empty';

import { ApplicationCard } from '../-components/application-card';

import { listApplications, listWorkspaces } from '../../../server/functions';

import { DropdownMenuItem } from '@management-platform/ui/components/dropdown-menu';

const ApplicationsLayout = createResourceLayout({ resource: 'applications', name: 'ApplicationsLayoutResource' }).makeComposable({
  name: 'ApplicationsLayout',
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
    <ApplicationsLayout>
      <ApplicationsLayout.Header>
        <ApplicationsLayout.Heading>
          <ApplicationsLayout.Title>Applications</ApplicationsLayout.Title>
          <ApplicationsLayout.Description>Your managed and shared applications.</ApplicationsLayout.Description>
        </ApplicationsLayout.Heading>
        <ApplicationsLayout.Actions>
          <Button variant="outline" asChild>
            <Link to="/studio/workspaces">Manage workspaces</Link>
          </Button>
          <ApplicationsLayout.Menu>
            <DropdownMenuItem asChild>
              <Link to="/studio/applications" target="_blank" rel="noreferrer">
                Open in new tab
              </Link>
            </DropdownMenuItem>
          </ApplicationsLayout.Menu>
        </ApplicationsLayout.Actions>
      </ApplicationsLayout.Header>
      <ApplicationsLayout.Content>
        {live.isLoading ? (
          <p role="status">Loading applications…</p>
        ) : live.isLoadingError ? (
          <Alert variant="destructive">
            <AlertDescription>
              Unable to load applications.{' '}
              <Button variant="link" onClick={() => void collection.utils.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : live.data.length ? (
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
      </ApplicationsLayout.Content>
    </ApplicationsLayout>
  );
}
