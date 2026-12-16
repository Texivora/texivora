import { useQueries, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { applicationQueryOptions } from '../../-utils/queries';
import { pagesQueryOptions } from '../-utils/pages';
import { openApps } from '../-utils/parts';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open project's apps, each with its pages, for scopes to name. */
export function useProjectApps() {
  const { projectId } = projectRoute.useParams();
  const projects = useQuery(applicationQueryOptions());
  const parts =
    projects.data?.find((item) => item.id === projectId)?.parts ?? [];
  const apps = openApps(parts);
  const pages = useQueries({
    queries: apps.map((app) => pagesQueryOptions(projectId, app.id)),
  });

  return apps.map((app, index) => ({
    id: app.id,
    name: app.name,
    pages: pages[index]?.data ?? [],
  }));
}
