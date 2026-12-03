import type { QueryClient } from '@tanstack/react-query';
import { listApplications, listWorkspaces } from '../../../server/functions';

export function workspaceQueryOptions() {
  return {
    queryKey: ['workspaces'],
    queryFn: () => listWorkspaces(),
    staleTime: 30_000,
    refetchOnMount: false,
  };
}

export function applicationQueryOptions() {
  return {
    queryKey: ['applications'],
    queryFn: () => listApplications(),
    staleTime: 30_000,
    refetchOnMount: false,
  };
}

export async function loadStudioData(queryClient: QueryClient) {
  const hasWorkspaces =
    queryClient.getQueryData(workspaceQueryOptions().queryKey) !== undefined;
  const hasApplications =
    queryClient.getQueryData(applicationQueryOptions().queryKey) !== undefined;
  const [workspaces, applications] = await Promise.all([
    queryClient.query({
      ...workspaceQueryOptions(),
      staleTime: 'static',
    }),
    queryClient.query({
      ...applicationQueryOptions(),
      staleTime: 'static',
    }),
  ]);

  if (hasWorkspaces) {
    void queryClient.prefetchQuery(workspaceQueryOptions());
  }

  if (hasApplications) {
    void queryClient.prefetchQuery(applicationQueryOptions());
  }

  return { workspaces, applications };
}
