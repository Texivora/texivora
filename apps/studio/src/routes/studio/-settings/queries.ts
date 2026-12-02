import {
  searchApplicationSettings,
  searchWorkspaceSettings,
} from '../../../server/functions';

export function settingsWorkspaceQueryOptions(actorId: string, query: string) {
  return {
    queryKey: ['workspaces', actorId, 'settings', query],
    queryFn: () => searchWorkspaceSettings({ data: { query } }),
    staleTime: 30_000,
  };
}

export function settingsApplicationQueryOptions(
  actorId: string,
  query: string,
  workspace?: string,
) {
  return {
    queryKey: ['applications', actorId, 'settings', query, workspace],
    queryFn: () => searchApplicationSettings({ data: { query, workspace } }),
    staleTime: 30_000,
  };
}
