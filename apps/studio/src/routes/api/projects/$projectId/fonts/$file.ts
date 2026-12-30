import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../server/backend';

export const Route = createFileRoute('/api/projects/$projectId/fonts/$file')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleFontRead(request, params.projectId, params.file),
    },
  },
});
