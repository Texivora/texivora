import { createFileRoute } from '@tanstack/react-router';
import { querySearch } from '../../../-utils/query-search';

/**
 * The query editor on the Data screen, trying a query on development data.
 * The Data screen's dock renders it, below the collection.
 */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/_first/query',
)({ validateSearch: querySearch });
