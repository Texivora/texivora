import { useParams, useRouteContext } from '@tanstack/react-router';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { applicationQueryOptions, workspaceQueryOptions } from '../-utils/queries';

export function useWorkspace() {
  const { user } = useRouteContext({ from: '/studio' });
  const { workspaceId, applicationId } = useParams({ strict: false });
  const workspaces = useQuery(workspaceQueryOptions(user.id));
  const applications = useQuery({
    ...applicationQueryOptions(user.id),
    refetchInterval: 15000,
    placeholderData: keepPreviousData,
    initialData: [],
  });
  const selectedId = workspaceId ?? applications.data?.find((application) => application.id === applicationId)?.workspaceId;

  return {
    user,
    workspaces,
    applications,
    selectedId,
    selected: workspaces.data?.find((workspace) => workspace.id === selectedId),
    applicationId,
  };
}
