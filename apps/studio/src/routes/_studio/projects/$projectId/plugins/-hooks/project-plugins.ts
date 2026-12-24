import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useProjectPermission } from '../../../-hooks/project-access';
import { pluginsQueryOptions } from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The catalog for designers; others see only what the project has. */
export function useProjectPlugins() {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('design');
  const { data } = useSuspenseQuery(pluginsQueryOptions(projectId));

  return canDesign ? data : data.filter((plugin) => plugin.installation);
}
