import { useParams, useRouteContext } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { listApplications, listWorkspaces } from '../../../server/functions';

export function useWorkspace() {
  const { user } = useRouteContext({ from: '/studio' });
  const { workspaceId, applicationId } = useParams({ strict: false });
  const workspaces = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });
  const applications = useQuery({ queryKey: ['applications', user.id], queryFn: () => listApplications(), refetchInterval: 15000 });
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
