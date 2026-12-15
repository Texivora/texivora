import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/apps/$partId/releases/$releaseId/images/$file',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleReleaseImage(
          request,
          params.projectId,
          params.partId,
          params.releaseId,
          params.file,
        ),
    },
  },
});
