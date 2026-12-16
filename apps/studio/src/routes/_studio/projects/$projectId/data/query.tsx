import { createFileRoute } from '@tanstack/react-router';
import { querySearch } from '../../-utils/query-search';

/**
 * The query editor on the Data screen, trying a query on development data.
 * The parent route renders it beside the collections.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/data/query')(
  { validateSearch: querySearch },
);
