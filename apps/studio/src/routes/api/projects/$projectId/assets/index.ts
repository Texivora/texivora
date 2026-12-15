import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../server/backend';

export const Route = createFileRoute('/api/projects/$projectId/assets/')({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        getBackend().handleAssetUpload(request, params.projectId),
    },
  },
});
