import { useMatch } from '@tanstack/react-router';
import type { ItemEnvironment } from '@texivora/kernel';
import { useProjectPermission } from './project-access';

/**
 * The data a query shows: development data, as the canvas does, unless the
 * Data screen's URL asks for live data. Roles that do not design only see
 * live data.
 */
export function useItemEnvironment(): ItemEnvironment {
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });
  const canEditData = useProjectPermission('editor.editData');

  return canEditData && data?.search.env !== 'live' ? 'development' : 'live';
}

/**
 * Whether your role writes items of `environment`: development data takes
 * design, live data content. The server checks every write again.
 */
export function useCanEditItems(environment: ItemEnvironment) {
  const canEditData = useProjectPermission('editor.editData');
  const canEdit = useProjectPermission('editor.editItems');

  return environment === 'development' ? canEditData : canEdit;
}
