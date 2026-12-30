import { createFileRoute, notFound } from '@tanstack/react-router';
import { renderProjectPane } from '../-layout';
import { loadCollections } from './-utils/load-collections';

const renderCollection = renderProjectPane.forResource('collections');

/** One collection's items, beside the other collections. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/$collectionId',
)({
  loader: async ({
    context: { queryClient },
    params: { projectId, collectionId },
  }) => {
    const known = await loadCollections(queryClient, projectId);

    if (!known || known.some(({ id }) => id === collectionId)) {
      return;
    }

    // It can be newer than the collections read before.
    const fresh = await loadCollections(queryClient, projectId, {
      fresh: true,
    });

    if (!fresh?.some(({ id }) => id === collectionId)) {
      throw notFound();
    }
  },
  ...renderCollection({ component: '*' }),
});
