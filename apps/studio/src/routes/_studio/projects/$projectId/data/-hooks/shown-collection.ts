import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, useParams } from '@tanstack/react-router';
import { useBackendPart } from '../../../-hooks/backend-part';
import { collectionsQueryOptions } from '../../../-utils/collections';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * The Backend's collections, and the one the path names or else the first.
 * `named` tells which, since a named one may not exist.
 */
export function useShownCollection() {
  const { projectId } = projectRoute.useParams();
  const { collectionId } = useParams({ strict: false });
  const backend = useBackendPart();
  const { data: collections } = useSuspenseQuery(
    collectionsQueryOptions(projectId, backend?.id ?? ''),
  );
  const shown =
    collectionId === undefined
      ? collections[0]
      : collections.find(({ id }) => id === collectionId);

  return { collections, shown, named: collectionId !== undefined };
}
