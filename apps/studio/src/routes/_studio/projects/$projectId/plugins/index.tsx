import { createFileRoute } from '@tanstack/react-router';

/** Every plugin in a grid, which the parent route renders. */
export const Route = createFileRoute('/_studio/projects/$projectId/plugins/')(
  {},
);
