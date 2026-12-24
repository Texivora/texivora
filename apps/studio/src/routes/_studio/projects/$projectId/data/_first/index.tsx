import { createFileRoute } from '@tanstack/react-router';

/** The Data screen without a query, which shows only the first collection. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/_first/',
)({});
