import { getRouteApi } from '@tanstack/react-router';
import type { StatePreview } from '@texivora/kernel';
import { useMemo } from 'react';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** The element state the designer chose to look at and edit, if any. */
export function useStatePreview(): StatePreview | undefined {
  const { state, stateOwner } = pageRoute.useSearch();

  return useMemo(
    () => (state && stateOwner ? { owner: stateOwner, state } : undefined),
    [state, stateOwner],
  );
}
