import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/apps/$partId/releases/$releaseId/files/$file',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleReleaseFile(
          request,
          params.projectId,
          params.partId,
          params.releaseId,
          params.file,
        ),
    },
  },
});
