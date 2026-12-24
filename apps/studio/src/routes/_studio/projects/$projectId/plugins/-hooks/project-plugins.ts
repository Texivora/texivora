import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useProjectPermission } from '../../../-hooks/project-access';
import { offeredPlugins, pluginsQueryOptions } from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function useProjectPlugins() {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('design');
  const { data } = useSuspenseQuery(pluginsQueryOptions(projectId));

  return offeredPlugins(data, canDesign);
}
