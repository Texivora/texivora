import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { applicationQueryOptions } from '../../-utils/queries';
import { backendPart } from '../-utils/parts';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open project's Backend, while it has one that is not archived. */
export function useBackendPart() {
  const { projectId } = projectRoute.useParams();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  return project ? backendPart(project.parts) : undefined;
}
