import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection, useLiveQuery } from '@tanstack/react-db';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { useState } from 'react';
import { ApplicationCard } from '../../../../-components/application-card';
import { ApplicationsLayout, createRenderState } from '../../../../-layout';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../../../-utils/queries';

const route = getRouteApi('/studio/applications/');
export const defaultState = createRenderState({
  state: 'default',
  render: function ApplicationsPage() {
    const user = route.useRouteContext({
      select: ({ user }) => user,
    });
    const { workspaces: initialWorkspaces, applications: initialApplications } =
      route.useLoaderData({
        select: ({ workspaces, applications }) => ({
          workspaces,
          applications,
        }),
      });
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
    const live = useLiveQuery((query) =>
      query
        .from({ application: collection })
        .orderBy(({ application }) => application.name, 'asc'),
    );
    const workspaces = useQuery({
      ...workspaceQueryOptions(user.id),
      initialData: initialWorkspaces,
    });
    const applications = live.isLoading
      ? [...initialApplications].sort((a, b) => a.name.localeCompare(b.name))
      : live.data;

    if (live.isLoadingError) {
      return (
        <ApplicationsLayout.Error
          onRetry={() => void collection.utils.refetch()}
        />
      );
    }

    return (
      <ApplicationsLayout>
        {applications.length ? (
          <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
            {applications.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                canManage={Boolean(
                  workspaces.data?.some(
                    (workspace) => workspace.id === application.workspaceId,
                  ),
                )}
              />
            ))}
          </div>
        ) : (
          <Empty className='border bg-card'>
            <EmptyHeader>
              <EmptyTitle>
                <h2>Your next project starts here</h2>
              </EmptyTitle>
              <EmptyDescription>
                Create a workspace to register your applications, or accept an
                invitation to a shared application.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button asChild>
                <Link to='/studio/workspaces' search={{ editor: 'new' }}>
                  Create workspace
                </Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </ApplicationsLayout>
    );
  },
});
