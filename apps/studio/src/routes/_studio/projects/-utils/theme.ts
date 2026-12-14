import { getTheme } from '../../../../server/functions';

/** The project's saved theme. */
export function themeQueryOptions(projectId: string) {
  return {
    queryKey: ['theme', projectId],
    queryFn: () => getTheme({ data: { projectId } }),
    staleTime: 30_000,
  };
}
