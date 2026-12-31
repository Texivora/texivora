import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/plugin-files/$plugin/$file',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handlePluginFileRead(request, params),
    },
  },
});
