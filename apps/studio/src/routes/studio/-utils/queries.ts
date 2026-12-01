import type { QueryClient } from '@tanstack/react-query';

import { listApplications, listWorkspaces } from '../../../server/functions';

export function workspaceQueryOptions(actorId: string) {
  return { queryKey: ['workspaces', actorId], queryFn: () => listWorkspaces(), refetchOnMount: false };
}

export function applicationQueryOptions(actorId: string) {
  return { queryKey: ['applications', actorId], queryFn: () => listApplications(), refetchOnMount: false };
}

export async function loadStudioData(queryClient: QueryClient, actorId: string) {
  const [workspaces, applications] = await Promise.all([
    queryClient.query(workspaceQueryOptions(actorId)),
    queryClient.query(applicationQueryOptions(actorId)),
  ]);

  return { workspaces, applications };
}
