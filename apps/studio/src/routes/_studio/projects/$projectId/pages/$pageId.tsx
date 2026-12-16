import { createFileRoute, redirect } from '@tanstack/react-router';

// Page links from before projects had parts, such as saved Studio tabs, open
// the project's first Web app, which shares the project's ID.
export const Route = createFileRoute(
  '/_studio/projects/$projectId/pages/$pageId',
)({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/projects/$projectId/apps/$partId/pages/$pageId',
      params: { ...params, partId: params.projectId },
      search: true,
      replace: true,
    });
  },
});
