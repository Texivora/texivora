import { createFileRoute } from '@tanstack/react-router';
import { querySearch } from '../../../-utils/query-search';

/**
 * A variable's query on the Data screen, edited as a draft over
 * development data until it is saved. The Data route renders it.
 */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/variables/$variableId',
)({ validateSearch: querySearch });
