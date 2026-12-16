import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { collectionsQueryOptions } from '../-utils/collections';
import { useBackendPart } from './backend-part';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The open project's collections, which reference fields point at. */
export function useCollections() {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const { data } = useQuery(
    collectionsQueryOptions(projectId, backend?.id ?? ''),
  );

  return data ?? [];
}
