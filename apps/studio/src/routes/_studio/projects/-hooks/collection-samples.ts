import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { QueryCollection } from '@texivora/queries';
import { sampleItems, sampleItemsOptions } from '../-utils/item-pages';
import { useBackendPart } from './backend-part';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** A collection's development items, which the canvas can show a page as. */
export function useCollectionSamples(collection: QueryCollection | undefined) {
  const { projectId } = projectRoute.useParams();
  const backend = useBackendPart();
  const { data } = useQuery({
    ...sampleItemsOptions(projectId, backend?.id ?? '', collection?.slug ?? ''),
    enabled: backend !== undefined && collection !== undefined,
  });

  return collection && data ? sampleItems(collection, data) : [];
}
