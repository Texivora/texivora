import { getRouteApi } from '@tanstack/react-router';
import type { ItemEnvironment } from '@texivora/kernel';
import { useProjectPermission } from './project-access';

const dataRoute = getRouteApi('/_studio/projects/$projectId/data');

/**
 * The data the Data screen shows: development data when the URL asks for it
 * and your role designs, live data otherwise.
 */
export function useItemEnvironment(): ItemEnvironment {
  const { env } = dataRoute.useSearch();
  const canDesign = useProjectPermission('design');

  return env === 'development' && canDesign ? 'development' : 'live';
}

/**
 * Whether your role writes items of `environment`: development data takes
 * design, live data content. The server checks every write again.
 */
export function useCanEditItems(environment: ItemEnvironment) {
  const canDesign = useProjectPermission('design');
  const canEdit = useProjectPermission('content');

  return environment === 'development' ? canDesign : canEdit;
}
