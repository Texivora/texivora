import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/plugin-files/$plugin/',
)({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        getBackend().handlePluginFileUpload(
          request,
          params.projectId,
          params.plugin,
        ),
    },
  },
});
