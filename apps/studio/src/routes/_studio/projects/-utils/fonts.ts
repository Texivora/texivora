import { queryOptions, useQuery } from '@tanstack/react-query';
import { listFonts } from '../../../../server/functions';

const noFonts: Awaited<ReturnType<typeof listFonts>> = [];

/** Every font that text of the project can have, from all plugins. */
export function fontsQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ['project-fonts', projectId],
    queryFn: () => listFonts({ data: { projectId } }),
    staleTime: 30_000,
  });
}

/** The same, and none while they load. */
export function useProjectFonts(projectId: string) {
  return useQuery(fontsQueryOptions(projectId)).data ?? noFonts;
}
