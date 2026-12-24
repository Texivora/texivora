import { queryOptions } from '@tanstack/react-query';
import {
  listAgents,
  searchApplicationSettings,
  searchWorkspaceSettings,
} from '../../../server/functions';

/** Read again on each visit: an agent connects outside this page. */
export const agentsQueryOptions = queryOptions({
  queryKey: ['agents'],
  queryFn: () => listAgents(),
});

export function settingsWorkspaceQueryOptions(query: string) {
  return {
    queryKey: ['workspaces', 'settings', query],
    queryFn: () => searchWorkspaceSettings({ data: { query } }),
    staleTime: 30_000,
  };
}

export function settingsApplicationQueryOptions(
  query: string,
  workspace?: string,
) {
  return {
    queryKey: ['applications', 'settings', query, workspace],
    queryFn: () => searchApplicationSettings({ data: { query, workspace } }),
    staleTime: 30_000,
  };
}
