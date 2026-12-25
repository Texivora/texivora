import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { type ApplicationPermission, roleAllows } from '@texivora/kernel';
import { applicationQueryOptions } from '../../-utils/queries';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open project, as the list of your projects has it. */
export function useOpenProject() {
  const { projectId } = projectRoute.useParams();
  const projects = useQuery(applicationQueryOptions());

  return projects.data?.find((item) => item.id === projectId);
}

/**
 * Whether your role in the open project gives `permission`. The server checks
 * every operation again; this only decides what Studio offers.
 */
export function useProjectPermission(permission: ApplicationPermission) {
  const project = useOpenProject();

  return project ? roleAllows(project.role, permission) : false;
}
