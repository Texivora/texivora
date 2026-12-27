import { queryOptions } from '@tanstack/react-query';
import { getVariables } from '../../../../server/functions';

export type SavedVariables = Awaited<ReturnType<typeof getVariables>>;

// Apart from the helpers that read a variable's query: those need the SQL
// parser, and the tabs, which every screen shows, only need the names.
export function variablesQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['variables', projectId],
    queryFn: () => getVariables({ data: { projectId } }),
    staleTime: 30_000,
  });
}
