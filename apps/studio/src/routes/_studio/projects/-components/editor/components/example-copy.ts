import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { CopyNode } from '@texivora/kernel';
import { pageQueryOptions } from '../../../-utils/pages';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** The first copy of a component on the page that it was opened from. */
export function useExampleCopy(componentId: string | undefined) {
  const { projectId, partId, pageId } = pageRoute.useParams();
  const page = useQuery({
    ...pageQueryOptions(projectId, partId, pageId),
    enabled: componentId !== undefined,
  });

  return page.data?.document.nodes.find(
    (node): node is CopyNode =>
      node.type === 'component' && node.component === componentId,
  );
}
