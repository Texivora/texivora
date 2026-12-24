import { createFileRoute } from '@tanstack/react-router';

/** One plugin beside the list of them, which the parent route renders. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/plugins/$pluginId',
)({});
