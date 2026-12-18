import { createFileRoute } from '@tanstack/react-router';

/** One collection on the Data screen, which the parent route renders. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/data/$collectionId',
)({});
