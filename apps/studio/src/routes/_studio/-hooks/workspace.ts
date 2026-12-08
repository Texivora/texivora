import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useParams, useRouteContext } from '@tanstack/react-router';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../-utils/queries';

export function useWorkspace() {
  const { user } = useRouteContext({ from: '/_studio' });
  const {
    workspaceId,
    applicationId: legacyApplicationId,
    projectId,
  } = useParams({ strict: false });
  const applicationId = projectId ?? legacyApplicationId;
  const workspaces = useQuery(workspaceQueryOptions());
  const applications = useQuery({
    ...applicationQueryOptions(),
    refetchInterval: 15000,
    placeholderData: keepPreviousData,
  });
  const selectedId =
    workspaceId ??
    applications.data?.find((application) => application.id === applicationId)
      ?.workspaceId;

  return {
    user,
    workspaces,
    applications,
    selectedId,
    selected: workspaces.data?.find((workspace) => workspace.id === selectedId),
    applicationId,
  };
}
