import { createFileRoute } from '@tanstack/react-router';

/** The Content screen with one page, in the app that Publish then acts on. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/content/$partId/$pageId',
)({});
