import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/apps/$partId/releases/$releaseId/export',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleReleaseExport(
          request,
          params.projectId,
          params.partId,
          params.releaseId,
        ),
    },
  },
});
