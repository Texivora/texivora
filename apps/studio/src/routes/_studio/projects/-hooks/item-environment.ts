import { useMatch } from '@tanstack/react-router';
import type { ItemEnvironment } from '@texivora/kernel';
import { useProjectPermission } from './project-access';

/**
 * The data a query shows. On the Data screen: development data when the URL
 * asks for it and your role designs, live data otherwise. Beside a page:
 * development data, as the canvas shows.
 */
export function useItemEnvironment(): ItemEnvironment {
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });
  const canDesign = useProjectPermission('design');
  const asked = data ? data.search.env === 'development' : true;

  return asked && canDesign ? 'development' : 'live';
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
