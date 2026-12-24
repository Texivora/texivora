import { createFileRoute } from '@tanstack/react-router';
import { querySearch } from '../../../../-utils/query-search';

/**
 * A variable's query on the Data screen, edited as a draft over
 * development data until it is saved. The Data screen's dock renders it.
 */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/_first/variables/$variableId',
)({ validateSearch: querySearch });
