import type { QueryClient } from '@tanstack/react-query';
import { listApplications, listWorkspaces } from '../../../server/functions';

export function workspaceQueryOptions(actorId: string) {
  return {
    queryKey: ['workspaces', actorId],
    queryFn: () => listWorkspaces(),
    staleTime: 30_000,
    refetchOnMount: false,
  };
}

export function applicationQueryOptions(actorId: string) {
  return {
    queryKey: ['applications', actorId],
    queryFn: () => listApplications(),
    staleTime: 30_000,
    refetchOnMount: false,
  };
}

export async function loadStudioData(
  queryClient: QueryClient,
  actorId: string,
) {
  const hasWorkspaces =
    queryClient.getQueryData(workspaceQueryOptions(actorId).queryKey) !==
    undefined;
  const hasApplications =
    queryClient.getQueryData(applicationQueryOptions(actorId).queryKey) !==
    undefined;
  const [workspaces, applications] = await Promise.all([
    queryClient.query({
      ...workspaceQueryOptions(actorId),
      staleTime: 'static',
    }),
    queryClient.query({
      ...applicationQueryOptions(actorId),
      staleTime: 'static',
    }),
  ]);

  if (hasWorkspaces) {
    void queryClient.prefetchQuery(workspaceQueryOptions(actorId));
  }

  if (hasApplications) {
    void queryClient.prefetchQuery(applicationQueryOptions(actorId));
  }

  return { workspaces, applications };
}
