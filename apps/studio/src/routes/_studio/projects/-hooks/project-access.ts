import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { applicationQueryOptions } from '../../-utils/queries';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * Whether the open project belongs to one of your workspaces. Owners change
 * it; people it is shared with only see it.
 */
export function useCanManageProject() {
  const { projectId } = projectRoute.useParams();
  const { workspaces } = projectRoute.useLoaderData();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  return workspaces.some((workspace) => workspace.id === project?.workspaceId);
}
